import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

const DEFAULT_ADMIN_EMAIL = (
  process.env['INITIAL_ADMIN_EMAIL'] || 'koyyamoulyasri@gmail.com'
).toLowerCase();

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string;
  avatarUrl: string;
  role: string;
  isBlocked: boolean;
  emailVerified: boolean;
}

export interface AuthRequest extends Request {
  dbUser?: DbUser;
}

export async function syncFirebaseUser(params: {
  uid: string;
  email: string;
  name?: string;
  avatarUrl?: string;
  emailVerified?: boolean;
}): Promise<DbUser> {
  const normalizedEmail = params.email.toLowerCase();
  const isInitialAdmin = normalizedEmail === DEFAULT_ADMIN_EMAIL;

  try {
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existingByEmail[0]) {
      const targetRole = isInitialAdmin ? 'admin' : existingByEmail[0].role;
      const updated = await db
        .update(users)
        .set({
          uid: params.uid,
          name: existingByEmail[0].name || params.name || normalizedEmail.split('@')[0],
          avatarUrl: existingByEmail[0].avatarUrl || params.avatarUrl || '',
          emailVerified: existingByEmail[0].emailVerified || Boolean(params.emailVerified),
          role: targetRole,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          name: users.name,
          phone: users.phone,
          avatarUrl: users.avatarUrl,
          role: users.role,
          isBlocked: users.isBlocked,
          emailVerified: users.emailVerified,
        });
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        name: params.name || normalizedEmail.split('@')[0],
        avatarUrl: params.avatarUrl || '',
        emailVerified: Boolean(params.emailVerified),
        role: isInitialAdmin ? 'admin' : 'customer',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          updatedAt: new Date(),
        },
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
        role: users.role,
        isBlocked: users.isBlocked,
        emailVerified: users.emailVerified,
      });

    return inserted[0];
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Authentication sync failed. Please try again.', { cause: error });
  }
}

async function resolveBearerUser(req: Request): Promise<DbUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  // Check HMAC local email/password session token first
  if (token.startsWith('kova.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    const found = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
        role: users.role,
        isBlocked: users.isBlocked,
        emailVerified: users.emailVerified,
      })
      .from(users)
      .where(eq(users.uid, payload.uid))
      .limit(1);
    return found[0] || null;
  }

  // Otherwise verify cryptographic Firebase ID token
  const decoded = await adminAuth.verifyIdToken(token);
  const email = decoded.email || `${decoded.uid}@firebase.local`;
  return syncFirebaseUser({
    uid: decoded.uid,
    email,
    name: decoded.name || '',
    avatarUrl: decoded.picture || '',
    emailVerified: Boolean(decoded.email_verified),
  });
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = await resolveBearerUser(req);
    if (user && !user.isBlocked) {
      req.dbUser = user;
    }
  } catch {
    // Ignore invalid optional tokens
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = await resolveBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    if (user.isBlocked) {
      res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
      return;
    }
    req.dbUser = user;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.dbUser || req.dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
};
