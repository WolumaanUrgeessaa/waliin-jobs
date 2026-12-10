import { Router } from 'express';
import { getImpactAnalytics } from '../../services/impactAnalytics.js';

export const adminImpactRouter = Router();
adminImpactRouter.get('/', async (_req, res, next) => {
  try { res.json({ data: await getImpactAnalytics() }); }
  catch (error) { next(error); }
});
