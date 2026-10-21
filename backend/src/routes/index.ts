import { Router } from 'express';
import { publicJobsRouter } from './public/jobs.js';
import { publicMiscRouter } from './public/misc.js';
import { publicTaxonomyRouter } from './public/taxonomy.js';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) => {
  res.json({ service: 'waliin-jobs-api', version: '0.1.0' });
});

apiRouter.use('/jobs', publicJobsRouter);
apiRouter.use(publicTaxonomyRouter);
apiRouter.use(publicMiscRouter);
