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
import { adminApplicationsRouter } from './applications.js';
import { adminEmailDeliveriesRouter } from './emailDeliveries.js';
import { adminSettingsRouter } from './settings.js';
import { adminPremiumRouter } from './premium.js';
import { adminEmploymentOutcomesRouter } from './employmentOutcomes.js';
import { adminImpactRouter } from './impact.js';
import { adminEmployersRouter } from './employers.js';

export const adminRouter = Router();

adminRouter.use('/dashboard', adminDashboardRouter);
adminRouter.use('/sources', adminSourcesRouter);
adminRouter.use('/jobs', adminJobsRouter);
adminRouter.use('/import-runs', adminImportRunsRouter);
adminRouter.use('/taxonomy', adminTaxonomyRouter);
adminRouter.use('/users', requireRole('ADMIN'), adminUsersRouter);
adminRouter.use('/audit-logs', requireRole('ADMIN'), adminAuditRouter);
adminRouter.use('/telegram', requireRole('ADMIN'), adminTelegramRouter);
adminRouter.use('/applications', adminApplicationsRouter);
adminRouter.use('/email-deliveries', requireRole('ADMIN'), adminEmailDeliveriesRouter);
// Settings: GET (read) is available to all admin roles; write/reset is
// restricted to ADMIN inside the settings router via requireRole checks.
adminRouter.use('/settings', adminSettingsRouter);
adminRouter.use('/premium', requireRole('ADMIN'), adminPremiumRouter);
adminRouter.use('/employment-outcomes', requireRole('ADMIN'), adminEmploymentOutcomesRouter);
adminRouter.use('/impact', requireRole('ADMIN'), adminImpactRouter);
adminRouter.use('/employers', requireRole('ADMIN'), adminEmployersRouter);
