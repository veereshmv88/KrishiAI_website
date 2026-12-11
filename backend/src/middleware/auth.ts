import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import argon2 from 'argon2';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { Role } from '@prisma/client';

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
  fullName: string;
  district: string;
  taluk: string;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  return argon2.verify(hash, plain);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAccessToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, fullName: user.fullName, district: user.district, taluk: user.taluk },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessTtl as jwt.SignOptions['expiresIn'] }
  );
}

export function signRefreshToken(userId: string, sessionId: string): string {
  return jwt.sign(
    { sub: userId, sid: sessionId },
    env.jwtRefreshSecret,
    { expiresIn: `${env.jwtRefreshTtlDays}d` }
  );
}

export function verifyAccessToken(token: string): AuthUser {
  const payload = jwt.verify(token, env.jwtAccessSecret) as jwt.JwtPayload;
  return {
    id: String(payload.sub),
    email: String(payload.email),
    role: payload.role as Role,
    fullName: String(payload.fullName || ''),
    district: String(payload.district || ''),
    taluk: String(payload.taluk || ''),
  };
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const decoded = verifyAccessToken(token);
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, email: true, role: true, fullName: true, district: true, taluk: true, suspended: true },
    });
    if (!dbUser) return res.status(401).json({ error: 'User no longer exists' });
    if (dbUser.suspended) return res.status(403).json({ error: 'Account is suspended by administrator' });

    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      fullName: dbUser.fullName,
      district: dbUser.district,
      taluk: dbUser.taluk,
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired access token' });
  }
}

export function requireRole(...allowed: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({ error: `Forbidden: requires ${allowed.join(' or ')} role` });
    }
    return next();
  };
}
