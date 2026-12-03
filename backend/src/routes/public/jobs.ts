import { Router } from 'express';
import { ApiError } from '../../middleware/errorHandler.js';
import { getPublicJob, searchJobs } from '../../services/jobSearchService.js';
import { jobsQuerySchema, slugParamSchema } from '../../schemas/publicApi.js';

export const publicJobsRouter = Router();

publicJobsRouter.get('/', async (req, res) => {
  const params = jobsQuerySchema.parse(req.query);
  const result = await searchJobs(params);
  res.json(result);
});

publicJobsRouter.get('/:slugOrId', async (req, res) => {
  const key = slugParamSchema.parse(req.params.slugOrId);
  const job = await getPublicJob(key);
  if (!job) {
    throw new ApiError(404, 'Job not found', 'JOB_NOT_FOUND');
  }
  res.json({ data: job });
});
