import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({ prismaMock: {
  candidateProfile: { findUnique: vi.fn() },
  employmentOutcome: { findMany: vi.fn(), create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  employmentOutcomeEvent: { create: vi.fn() },
  jobApplication: { findFirst: vi.fn() },
  job: { findUnique: vi.fn() },
  $transaction: vi.fn(),
} }));

vi.mock('../src/lib/prisma.js', () => ({ prisma: prismaMock }));

import { employmentOutcomesRouter } from '../src/routes/employmentOutcomes.js';

const app = express();
app.use(express.json());
app.use((req, _res, next) => { req.user = { id: 'candidate-1', email: 'candidate@example.test', name: 'Candidate', role: 'CANDIDATE', photoUrl: null }; next(); });
app.use('/outcomes', employmentOutcomesRouter);
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const err = error as { statusCode?: number; code?: string; message?: string };
  res.status(err.statusCode ?? 500).json({ error: { code: err.code, message: err.message } });
});

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.candidateProfile.findUnique.mockResolvedValue({ id: 'profile-1' });
  prismaMock.employmentOutcome.create.mockResolvedValue({ id: 'outcome-1', verificationStatus: 'SELF_REPORTED' });
  prismaMock.employmentOutcome.findFirst.mockResolvedValue(null);
  prismaMock.employmentOutcome.update.mockResolvedValue({ id: 'outcome-1', verificationStatus: 'SELF_REPORTED' });
  prismaMock.employmentOutcomeEvent.create.mockResolvedValue({});
  prismaMock.$transaction.mockImplementation((callback) => callback({
    employmentOutcome: { create: prismaMock.employmentOutcome.create, update: prismaMock.employmentOutcome.update },
    employmentOutcomeEvent: { create: prismaMock.employmentOutcomeEvent.create },
  }));
});

describe('candidate employment outcome reporting', () => {
  it('creates a self-reported outcome and never marks it verified on submission', async () => {
    const response = await request(app).post('/outcomes').send({
      employerName: 'Example Ltd', jobTitle: 'Analyst', employmentType: 'FULL_TIME',
      startedAt: '2026-01-15T00:00:00.000Z', discoverySource: 'Waliin Jobs',
    });

    expect(response.status).toBe(201);
    expect(response.body.data.verificationStatus).toBe('SELF_REPORTED');
    expect(prismaMock.employmentOutcome.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ attribution: 'UNKNOWN', verificationStatus: 'SELF_REPORTED', profileId: 'profile-1' }) }));
    expect(prismaMock.employmentOutcomeEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorUserId: 'candidate-1', toStatus: 'SELF_REPORTED' }) }));
  });

  it('does not allow linking another candidate’s application', async () => {
    prismaMock.jobApplication.findFirst.mockResolvedValue(null);
    const response = await request(app).post('/outcomes').send({
      employerName: 'Example Ltd', jobTitle: 'Analyst', employmentType: 'FULL_TIME',
      startedAt: '2026-01-15T00:00:00.000Z', discoverySource: 'Waliin Jobs', applicationId: 'b8f9251a-002c-4a61-a329-0a2c7eecf71c',
    });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('APPLICATION_NOT_FOUND');
    expect(prismaMock.employmentOutcome.create).not.toHaveBeenCalled();
  });

  it('attributes a linked external application as external, never as a direct placement', async () => {
    prismaMock.jobApplication.findFirst.mockResolvedValue({ id: 'app-1', jobId: 'job-1', applicationType: 'EXTERNAL' });
    prismaMock.employmentOutcome.create.mockResolvedValue({ id: 'outcome-1', verificationStatus: 'SELF_REPORTED' });
    const response = await request(app).post('/outcomes').send({
      employerName: 'Example Ltd', jobTitle: 'Analyst', employmentType: 'FULL_TIME',
      startedAt: '2026-01-15T00:00:00.000Z', discoverySource: 'Waliin Jobs', applicationId: 'b8f9251a-002c-4a61-a329-0a2c7eecf71c',
    });

    expect(response.status).toBe(201);
    expect(prismaMock.employmentOutcome.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ applicationId: 'b8f9251a-002c-4a61-a329-0a2c7eecf71c', jobId: 'job-1', attribution: 'EXTERNAL_TRACKED_APPLICATION' }) }));
  });

  it('does not let candidates edit a report while it is verified', async () => {
    prismaMock.employmentOutcome.findFirst.mockResolvedValue({ id: 'outcome-1', profileId: 'profile-1', verificationStatus: 'EMPLOYER_CONFIRMED' });
    const response = await request(app).patch('/outcomes/b8f9251a-002c-4a61-a329-0a2c7eecf71c').send({ jobTitle: 'Changed title' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('OUTCOME_LOCKED');
    expect(prismaMock.employmentOutcome.update).not.toHaveBeenCalled();
  });
});
