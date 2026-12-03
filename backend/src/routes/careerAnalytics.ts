import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../middleware/errorHandler.js';
import { hasPremiumFeature } from '../services/premiumEntitlements.js';
import { getPersonalCareerAnalytics } from '../services/careerAnalytics.js';

export const careerAnalyticsRouter = Router();
const searchActivityLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'SEARCH_ACTIVITY_RATE_LIMITED', message: 'Search activity logging is temporarily limited.' } },
});

careerAnalyticsRouter.post('/search-activity', searchActivityLimiter, async (req, res, next) => {
  try {
    const payload = z.object({ hasKeyword: z.boolean() }).strict().parse(req.body);
    const profile = await prisma.candidateProfile.findUnique({ where: { userId: req.user!.id }, select: { id: true } });
    if (!profile) throw new ApiError(404, 'Candidate profile not found', 'PROFILE_NOT_FOUND');
    const now = new Date();
    const activityDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    await prisma.candidateSearchActivity.upsert({
      where: { profileId_activityDate: { profileId: profile.id, activityDate } },
      create: { profileId: profile.id, activityDate, searchCount: 1, keywordSearchCount: payload.hasKeyword ? 1 : 0, lastSearchedAt: now },
      update: {
        searchCount: { increment: 1 },
        ...(payload.hasKeyword ? { keywordSearchCount: { increment: 1 } } : {}),
        lastSearchedAt: now,
      },
    });
    res.status(204).end();
  } catch (error) { next(error); }
});

careerAnalyticsRouter.get('/personal', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    if (!await hasPremiumFeature(userId, 'advanced_career_analytics')) throw new ApiError(403, 'Advanced career analytics requires premium access', 'PREMIUM_FEATURE_REQUIRED');
    const profile = await prisma.candidateProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!profile) throw new ApiError(404, 'Candidate profile not found', 'PROFILE_NOT_FOUND');
    res.json({ data: await getPersonalCareerAnalytics(profile.id) });
  } catch (error) { next(error); }
});
