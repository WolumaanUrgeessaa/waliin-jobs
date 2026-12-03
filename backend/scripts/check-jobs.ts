import { prisma } from '../src/lib/prisma.js';

const demo = await prisma.job.findMany({
  where: { isDemo: true },
  select: { slug: true, postedAt: true, reviewStatus: true, status: true },
  orderBy: { postedAt: 'desc' },
  take: 3,
});
const real = await prisma.job.findMany({
  where: { sourceId: '681d19d0-11c6-4c74-b2a6-e80f541ed155' },
  select: { slug: true, postedAt: true, reviewStatus: true, status: true, source: { select: { name: true } } },
  orderBy: { postedAt: 'desc' },
  take: 5,
});
const counts = await prisma.job.groupBy({
  by: ['isDemo', 'reviewStatus'],
  _count: { _all: true },
});
console.log('demo jobs (newest 3):', JSON.stringify(demo, null, 1));
console.log('real jobs (newest 5):', JSON.stringify(real, null, 1));
console.log('counts:', JSON.stringify(counts));
await prisma.$disconnect();
