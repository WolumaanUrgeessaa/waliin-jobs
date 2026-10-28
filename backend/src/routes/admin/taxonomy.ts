import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { slugify } from '../../utils/slug.js';
import { writeAuditLog } from '../../utils/audit.js';

export const adminTaxonomyRouter = Router();

// Base field definitions WITHOUT defaults so the PATCH schemas (via
// .partial()) never leak create-time defaults into partial updates — in
// Zod 4, .partial() of a schema with .default() keeps the default, which
// would e.g. re-activate a deactivated category on an unrelated PATCH.
const categoryFieldsBase = {
  name: z.string().min(1).max(200),
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9-]+$/, 'slug must be lowercase alphanumeric with dashes')
    .optional(),
  parentId: z.uuid().nullish(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(10_000),
} as const;

const categoryCreateSchema = z.object({
  ...categoryFieldsBase,
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
});

const categoryPatchSchema = z.object(categoryFieldsBase).partial();

const locationFieldsBase = {
  name: z.string().min(1).max(200),
  slug: z.string().min(1).max(200).regex(/^[a-z0-9-]+$/).optional(),
  region: z.string().min(1).max(120),
  parentId: z.uuid().nullish(),
  isActive: z.boolean(),
} as const;

const locationCreateSchema = z.object({
  ...locationFieldsBase,
  isActive: z.boolean().default(true),
});

const locationPatchSchema = z.object(locationFieldsBase).partial();

adminTaxonomyRouter.get('/categories', async (_req, res, next) => {
  try {
    const data = await prisma.jobCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        parentId: true,
        isActive: true,
        sortOrder: true,
        parent: { select: { id: true, name: true } },
        _count: { select: { jobs: true, children: true } },
      },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminTaxonomyRouter.post('/categories', async (req, res, next) => {
  try {
    const body = categoryCreateSchema.parse(req.body);
    const slug = body.slug ?? slugify(body.name);
    const category = await prisma.jobCategory.create({
      data: { name: body.name, slug, parentId: body.parentId ?? null, isActive: body.isActive, sortOrder: body.sortOrder },
    });
    await writeAuditLog({ req, action: 'category.created', entityType: 'category', entityId: category.id, safeMetadata: { slug } });
    res.status(201).json({ data: category });
  } catch (err) {
    next(err);
  }
});

adminTaxonomyRouter.patch('/categories/:id', async (req, res, next) => {
  try {
    const body = categoryPatchSchema.parse(req.body);
    if (Object.keys(body).length === 0) {
      throw new ApiError(400, 'No fields to update', 'BAD_REQUEST');
    }
    const category = await prisma.jobCategory.update({ where: { id: req.params.id }, data: body });
    await writeAuditLog({
      req,
      action: 'category.updated',
      entityType: 'category',
      entityId: category.id,
      safeMetadata: { fields: Object.keys(body) },
    });
    res.json({ data: category });
  } catch (err) {
    next(err);
  }
});

adminTaxonomyRouter.delete('/categories/:id', async (req, res, next) => {
  try {
    const category = await prisma.jobCategory.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });
    await writeAuditLog({ req, action: 'category.deactivated', entityType: 'category', entityId: category.id });
    res.json({ data: category });
  } catch (err) {
    next(err);
  }
});

adminTaxonomyRouter.get('/locations', async (_req, res, next) => {
  try {
    const data = await prisma.location.findMany({
      orderBy: [{ region: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        region: true,
        parentId: true,
        isActive: true,
        parent: { select: { id: true, name: true } },
        _count: { select: { jobs: true, children: true } },
      },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminTaxonomyRouter.post('/locations', async (req, res, next) => {
  try {
    const body = locationCreateSchema.parse(req.body);
    const slug = body.slug ?? slugify(body.name);
    const location = await prisma.location.create({
      data: { name: body.name, slug, region: body.region, parentId: body.parentId ?? null, isActive: body.isActive },
    });
    await writeAuditLog({ req, action: 'location.created', entityType: 'location', entityId: location.id, safeMetadata: { slug } });
    res.status(201).json({ data: location });
  } catch (err) {
    next(err);
  }
});

adminTaxonomyRouter.patch('/locations/:id', async (req, res, next) => {
  try {
    const body = locationPatchSchema.parse(req.body);
    if (Object.keys(body).length === 0) {
      throw new ApiError(400, 'No fields to update', 'BAD_REQUEST');
    }
    const location = await prisma.location.update({ where: { id: req.params.id }, data: body });
    await writeAuditLog({
      req,
      action: 'location.updated',
      entityType: 'location',
      entityId: location.id,
      safeMetadata: { fields: Object.keys(body) },
    });
    res.json({ data: location });
  } catch (err) {
    next(err);
  }
});

adminTaxonomyRouter.delete('/locations/:id', async (req, res, next) => {
  try {
    const location = await prisma.location.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });
    await writeAuditLog({ req, action: 'location.deactivated', entityType: 'location', entityId: location.id });
    res.json({ data: location });
  } catch (err) {
    next(err);
  }
});
