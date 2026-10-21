import { Router } from 'express';
import { contactSchema } from '../../schemas/publicApi.js';
import { logger } from '../../lib/logger.js';

export const publicMiscRouter = Router();

publicMiscRouter.post('/contact', async (req, res) => {
  const payload = contactSchema.parse(req.body);
  // MVP: no persistent storage of contact submissions; logged for the operator.
  logger.info(
    { contactNameLength: payload.name.length, contactMessageLength: payload.message.length },
    'contact form submission received',
  );
  res.status(202).json({ status: 'received' });
});
