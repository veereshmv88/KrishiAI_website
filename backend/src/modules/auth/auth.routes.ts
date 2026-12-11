import { Router } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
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

export default router;
