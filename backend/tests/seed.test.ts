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
  });

  it('ships the demo source disabled and PENDING_REVIEW', async () => {
    const source = await prisma.jobSource.findFirst({ where: { name: 'Demo Source (Local Seed)' } });
    expect(source).not.toBeNull();
    expect(source?.enabled).toBe(false);
    expect(source?.permissionStatus).toBe('PENDING_REVIEW');
    expect(source?.notes).toContain('must never be enabled');
  });

  it('ships every placeholder candidate disabled, and a reseed never enables anything (phase 5 gate)', async () => {
    const candidates = await prisma.jobSource.findMany({
      where: { name: { contains: 'candidate — pending review' } },
    });
    expect(candidates.length).toBeGreaterThanOrEqual(4);
    for (const candidate of candidates) {
      expect(candidate.enabled).toBe(false);
      expect(candidate.permissionStatus).toBe('PENDING_REVIEW');
      expect(candidate.sourceType).toBeTruthy();
      expect(candidate.notes).toContain('Source-Onboarding-Policy.md');
      expect(candidate.baseUrl).toContain('.invalid');
      expect(candidate.integrationConfig).toBeNull();
    }

    // Gate: enablement is an explicit admin action, never a reseed. Capture
    // current state (an admin may legitimately have enabled a PERMITTED
    // source), reseed, and verify nothing flipped to enabled and no
    // permission/enabled decision was overwritten.
    const before = await prisma.jobSource.findMany({
      select: { id: true, enabled: true, permissionStatus: true },
    });
    await runSeed();
    const after = await prisma.jobSource.findMany({
      where: { id: { in: before.map((s) => s.id) } },
      select: { id: true, enabled: true, permissionStatus: true },
    });
    const byId = new Map(after.map((s) => [s.id, s]));
    for (const src of before) {
      const reseeded = byId.get(src.id);
      expect(reseeded).toBeDefined();
      expect(reseeded?.enabled).toBe(src.enabled);
      expect(reseeded?.permissionStatus).toBe(src.permissionStatus);
    }
    // Every enabled source must carry a recorded PERMITTED decision.
    for (const src of after.filter((s) => s.enabled)) {
      expect(src.permissionStatus).toBe('PERMITTED');
    }
  });

  it('seeds the real onboarding sources with permission evidence recorded', async () => {
    const realSources = await prisma.jobSource.findMany({
      where: { name: { in: ['Ethiojobs', 'Ethiopian Reporter Jobs'] } },
    });
    expect(realSources.length).toBe(2);
    for (const source of realSources) {
      // PERMITTED per the owner directive + robots.txt allow; created disabled
      // (an admin may subsequently have enabled Ethiojobs — that decision is
      // verified preserved by the reseed test above, not overwritten here).
      expect(source.permissionStatus).toBe('PERMITTED');
      expect(source.termsUrl).toBeTruthy();
      expect(source.robotsTxtUrl).toBeTruthy();
      expect(source.attributionText).toBeTruthy();
      expect(source.rateLimit).toBe(10);
      expect(source.scheduleMinutes).toBe(360);
      expect(source.integrationConfig).not.toBeNull();
      expect(source.notes).toContain('Owner directive 2026-10-22');
      expect(source.notes).toContain('robots.txt');
      expect(source.notes).toContain('Docs/Collection-Sources.md');
    }
  });

  it('seeds the deferred sources as PENDING_REVIEW with audit reasons and no collection config', async () => {
    const deferred = await prisma.jobSource.findMany({
      where: { name: { in: ['Ezega (deferred)', 'HaHuJobs (deferred)'] } },
    });
    expect(deferred.length).toBe(2);
    for (const source of deferred) {
      expect(source.permissionStatus).toBe('PENDING_REVIEW');
      expect(source.enabled).toBe(false);
      expect(source.integrationConfig).toBeNull();
      expect(source.notes).toContain('DEFERRED');
      expect(source.notes).toContain('2026-10-27');
      expect(source.notes).toContain('Docs/Collection-Sources.md');
    }
  });

  it('drops the superseded §18 placeholder rows for sources with real records', async () => {
    const superseded = await prisma.jobSource.findMany({
      where: {
        name: {
          in: [
            'Ethiojobs (candidate — pending review)',
            'HaHuJobs (candidate — pending review)',
            'Ethiopian Reporter Jobs (candidate — pending review)',
          ],
        },
      },
    });
    expect(superseded).toHaveLength(0);
  });
});
