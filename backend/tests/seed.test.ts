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
});
