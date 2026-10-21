import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { ensureRedisConnected, getRedisClient } from './redis.js';
import type { AuthUser } from '../types/auth.js';

export const SESSION_COOKIE = 'wj_session';
export const CSRF_COOKIE = 'wj_csrf';
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12h sliding window

interface SessionData {
  userId: string;
  role: string;
}

function sessionKey(id: string): string {
  return `wj:session:${id}`;
}

export async function createSession(user: AuthUser): Promise<{ sessionId: string; csrfToken: string }> {
  const sessionId = randomBytes(32).toString('hex');
  const csrfToken = randomBytes(32).toString('hex');
  await ensureRedisConnected();
  const data: SessionData = { userId: user.id, role: user.role };
  await getRedisClient().set(sessionKey(sessionId), JSON.stringify(data), { EX: SESSION_TTL_SECONDS });
  return { sessionId, csrfToken };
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

export async function refreshSession(sessionId: string): Promise<void> {
  await ensureRedisConnected();
  await getRedisClient().expire(sessionKey(sessionId), SESSION_TTL_SECONDS);
}

export async function deleteSession(sessionId: string): Promise<void> {
  await ensureRedisConnected();
  await getRedisClient().del(sessionKey(sessionId));
}

export function setSessionCookies(res: Response, sessionId: string, csrfToken: string): void {
  const secure = env.NODE_ENV === 'production';
  res.cookie(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
  res.cookie(CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_TTL_SECONDS * 1000,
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
