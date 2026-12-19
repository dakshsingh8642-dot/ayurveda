import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

const ENV_JWT_SECRET = process.env.JWT_SECRET?.trim();
if (!ENV_JWT_SECRET && process.env.NODE_ENV === 'production') {
  console.warn(
    'Warning: JWT_SECRET is not set. Using a temporary runtime secret — sessions will reset after server restarts.'
  );
}
const RUNTIME_JWT_SECRET = ENV_JWT_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function signToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    RUNTIME_JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function verifyToken(token: string): { sub: number; role: string; email: string } | null {
  try {
    const decoded = jwt.verify(token, RUNTIME_JWT_SECRET) as {
      sub: number | string;
      role: string;
      email: string;
    };
    return {
      sub: Number(decoded.sub),
      role: decoded.role,
      email: decoded.email
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

export function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) return next();

  const payload = verifyToken(token);
  if (!payload) return next();

  const user = db
    .prepare('SELECT id, name, email, phone, role FROM users WHERE id = ?')
    .get(payload.sub) as AuthUser | undefined;

  if (user) {
    req.user = user;
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const user = db
    .prepare('SELECT id, name, email, phone, role FROM users WHERE id = ?')
    .get(payload.sub) as AuthUser | undefined;

  if (!user) {
    res.status(401).json({ error: 'Account no longer exists.' });
    return;
  }

  req.user = user;
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    next();
  });
}

export function hasEnvAdminPasscode(): boolean {
  return Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE && process.env.ADMIN_BOOTSTRAP_PASSCODE.trim().length > 0);
}

export function verifyEnvAdminPasscode(candidate: string): boolean {
  const configured = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
  if (!configured) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
