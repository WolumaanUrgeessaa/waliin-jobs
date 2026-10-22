import { prisma } from '../lib/prisma.js';
import type { NormalizedListing } from './types.js';

function tokenize(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2),
  );
}

export function titleSimilarity(a: string, b: string): number {
  const tokensA = tokenize(a);
  const tokensB = tokenize(b);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  // Overlap coefficient: containment of the shorter title in the longer one
  // scores 1.0 so additive modifiers ("(Remote)", ", Senior") count as minor variants.
  const smaller = Math.min(tokensA.size, tokensB.size);
  return smaller === 0 ? 0 : intersection / smaller;
}

export function duplicateScore(
  a: { title: string; employerName: string | null; locationText: string | null },
  b: { title: string; employerName: string | null; locationText: string | null },
): number {
  const titleScore = titleSimilarity(a.title, b.title);
  const employerMatch =
    a.employerName && b.employerName && a.employerName.toLowerCase() === b.employerName.toLowerCase() ? 1 : 0;
  const locationMatch =
    a.locationText && b.locationText && a.locationText.toLowerCase() === b.locationText.toLowerCase() ? 1 : 0;
  return titleScore * 0.7 + employerMatch * 0.2 + locationMatch * 0.1;
}

export const DUPLICATE_THRESHOLD = 0.85;

export async function findDuplicateCandidates(
  listing: NormalizedListing,
  selfJobId: string | null,
): Promise<Array<{ jobId: string; score: number }>> {
  const seeds: Array<{ id: string; title: string; employerName: string | null; locationText: string | null }> = [];

  if (listing.sourceExternalId) {
    const byExternal = await prisma.job.findFirst({
      where: {
        sourceExternalId: listing.sourceExternalId,
        id: { not: selfJobId ?? undefined },
        NOT: selfJobId ? { id: selfJobId } : undefined,
      },
      select: { id: true, title: true, employerName: true, locationText: true },
    });
    if (byExternal) seeds.push(byExternal);
  }

  const recent = await prisma.job.findMany({
    where: {
      ...(selfJobId ? { id: { not: selfJobId } } : {}),
      OR: [
        { canonicalUrl: listing.canonicalUrl },
        ...(listing.employerName ? [{ employerName: listing.employerName }] : []),
        ...(listing.city ? [{ city: listing.city }] : []),
        ...(listing.region ? [{ region: listing.region }] : []),
      ],
      createdAt: { gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) },
    },
    select: { id: true, title: true, employerName: true, locationText: true },
    take: 50,
  });
  seeds.push(...recent);

  const seen = new Set<string>();
  const matches: Array<{ jobId: string; score: number }> = [];
  for (const seed of seeds) {
    if (seen.has(seed.id) || seed.id === selfJobId) continue;
    seen.add(seed.id);
    const score = duplicateScore(listing, seed);
    if (score >= DUPLICATE_THRESHOLD) {
      matches.push({ jobId: seed.id, score });
    }
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 5);
}

export async function recordDuplicateCandidates(
  jobId: string,
  candidates: Array<{ jobId: string; score: number }>,
): Promise<number> {
  let recorded = 0;
  for (const candidate of candidates) {
    if (candidate.jobId === jobId) continue;
    try {
      await prisma.jobDuplicateCandidate.upsert({
        where: { jobId_possibleDuplicateJobId: { jobId: candidate.jobId, possibleDuplicateJobId: jobId } },
        create: {
          jobId: candidate.jobId,
          possibleDuplicateJobId: jobId,
          score: candidate.score,
          reason: 'fuzzy_title_employer_location',
          status: 'OPEN',
        },
        update: {},
      });
      recorded += 1;
    } catch {
      // Unique violation or race — already recorded.
    }
  }
  return recorded;
}
