import { describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { runSeed } from '../src/seed/run.js';

describe('seed / bootstrap', () => {
  it('creates the bootstrap admin, taxonomy, and clearly-labeled demo jobs idempotently', async () => {
    await runSeed();
    await runSeed(); // second run must not duplicate

    const admin = await prisma.user.findFirst({ where: { role: 'ADMIN', isActive: true } });
    expect(admin).not.toBeNull();
    expect(admin?.passwordHash).toMatch(/^\$argon2/);

    const categories = await prisma.jobCategory.count();
    expect(categories).toBeGreaterThanOrEqual(12);

    const regions = await prisma.location.count({ where: { parentId: null } });
    expect(regions).toBeGreaterThanOrEqual(7);

    const demoJobs = await prisma.job.findMany({ where: { isDemo: true } });
    expect(demoJobs.length).toBe(8);
    for (const job of demoJobs) {
      expect(job.descriptionText).toContain('DEMO RECORD');
      expect(job.slug).toBeTruthy();
      expect(job.contentHash).toMatch(/^[a-f0-9]{64}$/);
    }

    const source = await prisma.jobSource.findFirst({ where: { name: 'Demo Source (Local Seed)' } });
    expect(source?.enabled).toBe(false);
    expect(source?.permissionStatus).toBe('PENDING_REVIEW');
  });

  it('ships candidate sources disabled, pending review, with no active unreviewed source (phase 5 gate)', async () => {
    await runSeed();

    const candidates = await prisma.jobSource.findMany({
      where: { name: { contains: 'candidate — pending review' } },
    });
    expect(candidates.length).toBeGreaterThanOrEqual(7);
    for (const candidate of candidates) {
      expect(candidate.enabled).toBe(false);
      expect(candidate.permissionStatus).toBe('PENDING_REVIEW');
      expect(candidate.sourceType).toBeTruthy();
      expect(candidate.notes).toContain('Source-Onboarding-Policy.md');
      expect(candidate.baseUrl).toContain('.invalid');
      expect(candidate.integrationConfig).toBeNull();
    }

    const names = candidates.map((c) => c.name).join('|');
    expect(names).toContain('Ethiojobs');
    expect(names).toContain('HaHuJobs');
    expect(names).toContain('Ethiopian Reporter Jobs');
    expect(names).toContain('Josad');
    expect(names).toContain('Employer career pages');
    expect(names).toContain('NGO recruitment pages');
    expect(names).toContain('Public-sector vacancy pages');

    // Seeded sources (demo + candidates) must never be active without review.
    const seeded = await prisma.jobSource.findMany({
      where: { name: { in: ['Demo Source (Local Seed)', ...candidates.map((c) => c.name)] } },
    });
    expect(seeded.every((s) => !s.enabled && s.permissionStatus !== 'PERMITTED')).toBe(true);
  });
});
