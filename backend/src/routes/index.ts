import { Router } from 'express';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) => {
  res.json({ service: 'waliin-jobs-api', version: '0.1.0' });
});
