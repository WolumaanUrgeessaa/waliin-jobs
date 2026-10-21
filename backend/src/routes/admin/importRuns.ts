import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';

export const adminImportRunsRouter = Router();

const runStatusValues = ['PENDING', 'RUNNING', 'SUCCEEDED', 'PARTIAL', 'FAILED'] as const;

const listQuerySchema = z.object({
  sourceId: z.uuid().optional(),
  status: z.enum(runStatusValues).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

adminImportRunsRouter.get('/', async (req, res, next) => {
  try {
    const query = listQuerySchema.parse(req.query);
    const where = {
      ...(query.sourceId ? { sourceId: query.sourceId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const [total, data] = await Promise.all([
      prisma.importRun.count({ where }),
      prisma.importRun.findMany({
        where,
        orderBy: [{ startedAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { source: { select: { id: true, name: true } } },
      }),
    ]);
    res.json({ data, meta: { total, page: query.page, pageSize: query.pageSize } });
  } catch (err) {
    next(err);
  }
});

adminImportRunsRouter.get('/:id', async (req, res, next) => {
  try {
    const run = await prisma.importRun.findUnique({
      where: { id: req.params.id },
      include: {
        source: { select: { id: true, name: true, sourceType: true, baseUrl: true } },
        triggeredBy: { select: { id: true, email: true, name: true } },
      },
    });
    if (!run) {
      throw new ApiError(404, 'Import run not found', 'NOT_FOUND');
    }
    res.json({ data: run });
  } catch (err) {
    next(err);
  }
});
