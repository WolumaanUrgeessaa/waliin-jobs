import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { slugParamSchema } from '../../schemas/publicApi.js';
import { ApiError } from '../../middleware/errorHandler.js';

export const publicTaxonomyRouter = Router();

publicTaxonomyRouter.get('/categories', async (_req, res) => {
  const categories = await prisma.jobCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, name: true, slug: true, parentId: true },
  });

  const counts = await prisma.job.groupBy({
    by: ['categoryId'],
    where: { status: 'ACTIVE', reviewStatus: 'APPROVED', categoryId: { not: null } },
    _count: { _all: true },
  });
  const countByCategory = new Map(
    counts.map((row) => [row.categoryId, row._count._all] as const),
  );

  res.json({
    data: categories.map((category) => ({
      ...category,
      jobCount: countByCategory.get(category.id) ?? 0,
    })),
  });
});

publicTaxonomyRouter.get('/categories/:slug', async (req, res) => {
  const slug = slugParamSchema.parse(req.params.slug);
  const category = await prisma.jobCategory.findFirst({
    where: { slug, isActive: true },
    select: { id: true, name: true, slug: true, parentId: true },
  });
  if (!category) {
    throw new ApiError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  }
  res.json({ data: category });
});

publicTaxonomyRouter.get('/locations', async (_req, res) => {
  const locations = await prisma.location.findMany({
    where: { isActive: true },
    orderBy: [{ parentId: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, slug: true, region: true, parentId: true },
  });

  const counts = await prisma.job.groupBy({
    by: ['locationId'],
    where: { status: 'ACTIVE', reviewStatus: 'APPROVED', locationId: { not: null } },
    _count: { _all: true },
  });
  const countByLocation = new Map(counts.map((row) => [row.locationId, row._count._all] as const));

  res.json({
    data: locations.map((location) => ({
      ...location,
      jobCount: countByLocation.get(location.id) ?? 0,
    })),
  });
});

publicTaxonomyRouter.get('/locations/:slug', async (req, res) => {
  const slug = slugParamSchema.parse(req.params.slug);
  const location = await prisma.location.findFirst({
    where: { slug, isActive: true },
    select: { id: true, name: true, slug: true, region: true, parentId: true },
  });
  if (!location) {
    throw new ApiError(404, 'Location not found', 'LOCATION_NOT_FOUND');
  }
  res.json({ data: location });
});

publicTaxonomyRouter.get('/sources/public', async (_req, res) => {
  const sources = await prisma.jobSource.findMany({
    where: { jobs: { some: { status: 'ACTIVE', reviewStatus: 'APPROVED' } } },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, lastSuccessAt: true, updatedAt: true },
  });
  res.json({ data: sources });
});
