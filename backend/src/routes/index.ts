import { Router } from 'express';
import { publicJobsRouter } from './public/jobs.js';
import { publicMiscRouter } from './public/misc.js';
import { publicTaxonomyRouter } from './public/taxonomy.js';
import { adminAuthRouter } from './admin/auth.js';
import { adminRouter } from './admin/index.js';
import { requireAuth } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) => {
  res.json({ service: 'waliin-jobs-api', version: '0.1.0' });
});

apiRouter.use('/jobs', publicJobsRouter);
apiRouter.use(publicTaxonomyRouter);
apiRouter.use(publicMiscRouter);

// Admin: auth endpoints are public (login is rate-limited); everything else
// requires an authenticated session + CSRF token on state-changing methods.
apiRouter.use('/admin/auth', adminAuthRouter);
apiRouter.use('/admin', requireAuth, requireCsrf, adminRouter);
