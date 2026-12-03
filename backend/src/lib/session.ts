import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { ensureRedisConnected, getRedisClient } from './redis.js';
import type { AuthUser } from '../types/auth.js';
import { getSettings, type SecuritySettings } from '../services/settings.js';

export const SESSION_COOKIE = 'wj_session';
export const CSRF_COOKIE = 'wj_csrf';
const DEFAULT_SESSION_TTL_SECONDS = 12 * 60 * 60;

interface SessionData {
  userId: string;
  role: string;
  ttlSeconds?: number;
}

function sessionKey(id: string): string {
  return `wj:session:${id}`;
}

export async function createSession(user: AuthUser): Promise<{ sessionId: string; csrfToken: string; ttlSeconds: number }> {
  const sessionId = randomBytes(32).toString('hex');
  const csrfToken = randomBytes(32).toString('hex');
  const security = await getSettings('security') as SecuritySettings;
  const ttlSeconds = Math.max(5 * 60, Math.min(7 * 24 * 60 * 60, security.sessionTimeoutMinutes * 60 || DEFAULT_SESSION_TTL_SECONDS));
  await ensureRedisConnected();
  const data: SessionData = { userId: user.id, role: user.role, ttlSeconds };
  await getRedisClient().set(sessionKey(sessionId), JSON.stringify(data), { EX: ttlSeconds });
  return { sessionId, csrfToken, ttlSeconds };
}

export async function getSession(sessionId: string): Promise<SessionData | null> {
  await ensureRedisConnected();
  const raw = await getRedisClient().get(sessionKey(sessionId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionData;
  } catch {
    return null;
  }
}

export async function refreshSession(sessionId: string, ttlSeconds?: number): Promise<void> {
  const sessionTtl = ttlSeconds ?? DEFAULT_SESSION_TTL_SECONDS;
  await ensureRedisConnected();
  await getRedisClient().expire(sessionKey(sessionId), sessionTtl);
}

export async function deleteSession(sessionId: string): Promise<void> {
  await ensureRedisConnected();
  await getRedisClient().del(sessionKey(sessionId));
}

export function setSessionCookies(res: Response, sessionId: string, csrfToken: string, ttlSeconds = DEFAULT_SESSION_TTL_SECONDS): void {
  const secure = env.NODE_ENV === 'production';
  res.cookie(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: ttlSeconds * 1000,
  });
  res.cookie(CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: ttlSeconds * 1000,
  });
}

export function clearSessionCookies(res: Response): void {
  const secure = env.NODE_ENV === 'production';
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure, path: '/' });
  res.clearCookie(CSRF_COOKIE, { sameSite: 'lax', secure, path: '/' });
}

export function readSessionId(req: Request): string | null {
  const v = req.cookies?.[SESSION_COOKIE];
  return typeof v === 'string' && v.length > 0 ? v : null;
}
