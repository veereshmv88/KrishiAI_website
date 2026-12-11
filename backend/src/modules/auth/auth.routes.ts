import { Router } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { validateBody } from '../../middleware/validate';
import {
  AuthedRequest,
  hashPassword,
  hashToken,
  requireAuth,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
} from '../../middleware/auth';

const router = Router();

// Strictly disallow admin self-registration via public endpoint
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(10).max(16),
  role: z.enum(['farmer', 'buyer']),
  district: z.string().min(2),
  taluk: z.string().min(2),
  village: z.string().optional(),
  orgName: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

async function issueSessionTokens(user: {
  id: string;
  email: string;
  role: 'farmer' | 'buyer' | 'admin';
  fullName: string;
  district: string;
  taluk: string;
}, req: AuthedRequest) {
  const expiresAt = new Date(Date.now() + env.jwtRefreshTtlDays * 86400 * 1000);
  const session = await prisma.userSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: 'pending',
      userAgent: req.headers['user-agent'] || null,
      ipAddress: req.ip || null,
      expiresAt,
    },
  });
  const refreshToken = signRefreshToken(user.id, session.id);
  await prisma.userSession.update({
    where: { id: session.id },
    data: { refreshTokenHash: hashToken(refreshToken) },
  });
  const accessToken = signAccessToken(user);
  return { accessToken, refreshToken, sessionId: session.id };
}

router.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const { email, password, fullName, phone, role, district, taluk, village, orgName } = req.body;
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const passwordHash = await hashPassword(password);
    const created = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        fullName,
        phone,
        role,
        district,
        taluk,
        village: village || null,
        farmerProfile: role === 'farmer' ? { create: { farmName: orgName || village || null } } : undefined,
        buyerProfile: role === 'buyer' ? { create: { businessName: orgName || null } } : undefined,
      },
      select: { id: true, email: true, role: true, fullName: true, district: true, taluk: true, preferredLanguage: true, verified: true },
    });

    const tokens = await issueSessionTokens(created, req);
    return res.status(201).json({ user: created, ...tokens });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user || !(await verifyPassword(user.passwordHash, password))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (user.suspended) {
      return res.status(403).json({ error: 'Account is suspended by administrator' });
    }
    const tokens = await issueSessionTokens(user, req);
    const { passwordHash: _pw, ...safeUser } = user;
    return res.json({ user: safeUser, ...tokens });
  } catch (err) {
    return next(err);
  }
});

router.post('/refresh', validateBody(refreshSchema), async (req, res) => {
  try {
    const { refreshToken } = req.body;
    const decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as jwt.JwtPayload;
    const session = await prisma.userSession.findUnique({ where: { id: String(decoded.sid) }, include: { user: true } });
    if (!session || session.revoked || session.expiresAt < new Date()) {
      return res.status(401).json({ error: 'Refresh session expired or revoked' });
    }
    if (session.refreshTokenHash !== hashToken(refreshToken)) {
      await prisma.userSession.update({ where: { id: session.id }, data: { revoked: true } });
      return res.status(401).json({ error: 'Refresh token reuse detected; session revoked' });
    }
    await prisma.userSession.update({ where: { id: session.id }, data: { revoked: true } });
    const rotated = await issueSessionTokens(session.user, req);
    return res.json(rotated);
  } catch {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }
});

router.post('/logout', requireAuth, async (req: AuthedRequest, res) => {
  const { refreshToken } = req.body || {};
  if (refreshToken) {
    await prisma.userSession.updateMany({
      where: { userId: req.user!.id, refreshTokenHash: hashToken(String(refreshToken)) },
      data: { revoked: true },
    });
  } else {
    await prisma.userSession.updateMany({
      where: { userId: req.user!.id },
      data: { revoked: true },
    });
  }
  return res.json({ ok: true });
});

router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true, email: true, role: true, fullName: true, phone: true, district: true, taluk: true,
      village: true, preferredLanguage: true, textSize: true, highContrast: true, verified: true,
      trustScore: true, completedOrders: true, farmerProfile: true, buyerProfile: true, createdAt: true,
    },
  });
  return res.json({ user });
});

router.get('/sessions', requireAuth, async (req: AuthedRequest, res) => {
  const sessions = await prisma.userSession.findMany({
    where: { userId: req.user!.id, revoked: false },
    select: { id: true, userAgent: true, ipAddress: true, expiresAt: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ sessions });
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const email = z.string().email().parse(req.body?.email).trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.json({ ok: true, message: 'If an account matches this email, a reset code has been generated.' });
    }
    const rawCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawCode),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    return res.json({
      ok: true,
      message: 'Password reset code generated (valid for 15 minutes).',
      ...(env.nodeEnv !== 'production' ? { devResetCode: rawCode } : {}),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const body = z.object({
      email: z.string().email(),
      code: z.string().min(4).max(64),
      newPassword: z.string().min(8),
    }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email.trim().toLowerCase() } });
    if (!user) return res.status(400).json({ error: 'Invalid reset request' });

    const tokenRow = await prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        tokenHash: hashToken(body.code.trim().toUpperCase()),
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!tokenRow) return res.status(400).json({ error: 'Invalid or expired reset code' });

    const passwordHash = await hashPassword(body.newPassword);
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: tokenRow.id }, data: { usedAt: new Date() } }),
      prisma.userSession.updateMany({ where: { userId: user.id }, data: { revoked: true } }),
    ]);
    return res.json({ ok: true, message: 'Password updated successfully. Please sign in.' });
  } catch (err) {
    return next(err);
  }
});

router.post('/agent-callback', async (req, res, next) => {
  try {
    const body = z.object({
      name: z.string().min(2).max(120),
      phone: z.string().min(10).max(18),
      role: z.enum(['farmer', 'buyer']).default('farmer'),
      district: z.string().min(2),
      taluk: z.string().optional(),
      preferredLanguage: z.string().default('kn'),
      preferredSlot: z.string().optional(),
      notes: z.string().max(400).optional(),
    }).parse(req.body);

    const reqRow = await prisma.agentCallbackRequest.create({ data: body });
    return res.status(201).json({
      callbackRequest: reqRow,
      message: 'Agent callback scheduled. A KrishiAI onboarding helper will call you shortly.',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/device-credential', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({
      credentialType: z.enum(['pattern', 'webauthn']),
      secret: z.string().min(4).max(256),
      credentialId: z.string().optional(),
      deviceLabel: z.string().max(100).optional(),
    }).parse(req.body);

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const normalizedPhone = user.phone.replace(/\s+/g, '');
    const record = await prisma.deviceAuthCredential.create({
      data: {
        userId: user.id,
        phone: normalizedPhone,
        credentialType: body.credentialType,
        credentialHash: hashToken(`${user.id}:${body.secret}`),
        credentialId: body.credentialId || null,
        deviceLabel: body.deviceLabel || 'Web Browser Quick Unlock',
      },
    });
    return res.status(201).json({
      ok: true,
      credentialId: record.id,
      credentialType: record.credentialType,
      phone: normalizedPhone,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/device-login', async (req, res, next) => {
  try {
    const body = z.object({
      phone: z.string().min(10).max(18),
      credentialType: z.enum(['pattern', 'webauthn']),
      secret: z.string().min(4).max(256),
    }).parse(req.body);

    const cleanPhone = body.phone.replace(/\s+/g, '');
    const user = await prisma.user.findFirst({ where: { phone: cleanPhone } });
    if (!user) return res.status(401).json({ error: 'No account linked to this mobile number' });
    if (user.suspended) return res.status(403).json({ error: 'Account is suspended' });

    const cred = await prisma.deviceAuthCredential.findFirst({
      where: {
        userId: user.id,
        credentialType: body.credentialType,
        credentialHash: hashToken(`${user.id}:${body.secret}`),
      },
    });
    if (!cred) return res.status(401).json({ error: 'Invalid pattern or device biometric token' });

    await prisma.deviceAuthCredential.update({
      where: { id: cred.id },
      data: { lastUsedAt: new Date() },
    });
    const tokens = await issueSessionTokens(user, req);
    const { passwordHash: _pw, ...safeUser } = user;
    return res.json({ user: safeUser, ...tokens });
  } catch (err) {
    return next(err);
  }
});

export default router;
