import { Router } from 'express';
import { requireRole } from '../../middleware/auth.js';
import { adminDashboardRouter } from './dashboard.js';
import { adminSourcesRouter } from './sources.js';
import { adminJobsRouter } from './jobs.js';
import { adminImportRunsRouter } from './importRuns.js';
import { adminTaxonomyRouter } from './taxonomy.js';
import { adminUsersRouter } from './users.js';
import { adminAuditRouter } from './audit.js';
import { adminTelegramRouter } from './telegram.js';

export const adminRouter = Router();

adminRouter.use('/dashboard', adminDashboardRouter);
adminRouter.use('/sources', adminSourcesRouter);
adminRouter.use('/jobs', adminJobsRouter);
adminRouter.use('/import-runs', adminImportRunsRouter);
adminRouter.use('/taxonomy', adminTaxonomyRouter);
adminRouter.use('/users', requireRole('ADMIN'), adminUsersRouter);
adminRouter.use('/audit-logs', requireRole('ADMIN'), adminAuditRouter);
adminRouter.use('/telegram', requireRole('ADMIN'), adminTelegramRouter);
