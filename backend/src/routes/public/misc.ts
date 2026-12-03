import { Router } from 'express';
import { contactSchema } from '../../schemas/publicApi.js';
import { logger } from '../../lib/logger.js';
import { getPublicSettings } from '../../services/settings.js';
import { getPublicImpactSummary } from '../../services/impactAnalytics.js';

export const publicMiscRouter = Router();

publicMiscRouter.get('/impact', async (_req, res, next) => {
  try { res.json({ data: await getPublicImpactSummary() }); }
  catch (error) { next(error); }
});

/** GET /api/v1/settings — public platform settings (appearance + general, no secrets). */
publicMiscRouter.get('/settings', async (_req, res, next) => {
  try {
    const settings = await getPublicSettings();
    res.json({ data: settings });
  } catch (error) {
    next(error);
  }
});

publicMiscRouter.post('/contact', async (req, res) => {
  // Honeypot: real users never fill the hidden "website" field — accept and drop.
  const honeypot = typeof req.body?.website === 'string' ? req.body.website : '';
  if (honeypot) {
    res.status(202).json({ status: 'received' });
    return;
  }
  const payload = contactSchema.parse(req.body);
  // MVP: no persistent storage of contact submissions; logged for the operator.
  logger.info(
    { contactNameLength: payload.name.length, contactMessageLength: payload.message.length },
    'contact form submission received',
  );
  res.status(202).json({ status: 'received' });
});
