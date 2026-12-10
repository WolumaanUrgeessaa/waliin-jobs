import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { requireAuth, requireRole } from '../src/middleware/auth.js';

describe('application access-control middleware', () => {
  it('rejects application access when the session cookie is absent', async () => {
    const next = vi.fn();
    await requireAuth({ cookies: {} } as Request, {} as Response, next as NextFunction);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401, code: 'UNAUTHENTICATED' }));
  });

  it('rejects role-guarded access when no authenticated user is present', () => {
    const next = vi.fn();
    requireRole('ADMIN', 'EDITOR')({} as Request, {} as Response, next as NextFunction);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401, code: 'UNAUTHENTICATED' }));
  });

  it('rejects a candidate role from administrator-only application operations', () => {
    const next = vi.fn();
    const req = { user: { id: 'candidate-id', email: 'candidate@example.test', name: null, role: 'CANDIDATE', photoUrl: null } } as unknown as Request;
    requireRole('ADMIN', 'EDITOR')(req, {} as Response, next as NextFunction);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403, code: 'FORBIDDEN' }));
  });

  it('allows a candidate role through the candidate application role guard', () => {
    const next = vi.fn();
    const req = { user: { id: 'candidate-id', email: 'candidate@example.test', name: null, role: 'CANDIDATE', photoUrl: null } } as unknown as Request;
    requireRole('CANDIDATE')(req, {} as Response, next as NextFunction);
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });
});
