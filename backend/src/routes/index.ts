import { Router } from 'express';
import { publicJobsRouter } from './public/jobs.js';
import { publicMiscRouter } from './public/misc.js';
import { publicTaxonomyRouter } from './public/taxonomy.js';
import { adminAuthRouter } from './admin/auth.js';
import { adminRouter } from './admin/index.js';
import { oauthRouter } from './oauth.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { profileRouter } from './profile.js';
import { applicationsRouter } from './applications.js';
import { notificationsRouter } from './notifications.js';
import { premiumRouter } from './premium.js';
import { employmentOutcomesRouter } from './employmentOutcomes.js';
import { careerAnalyticsRouter } from './careerAnalytics.js';
import { publicCandidatesRouter } from './public/candidates.js';
import { publicPortfolioRouter } from './public/portfolio.js';
import { employerAuthRouter } from './employerAuth.js';
import { employerRouter } from './employer.js';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) => {
  res.json({ service: 'waliin-jobs-api', version: '0.1.0' });
});

apiRouter.use('/jobs', publicJobsRouter);
apiRouter.use('/candidates', publicCandidatesRouter);
apiRouter.use('/portfolio', publicPortfolioRouter);
apiRouter.use(publicTaxonomyRouter);
apiRouter.use(publicMiscRouter);
apiRouter.use('/auth', oauthRouter);
apiRouter.use('/employer/auth', employerAuthRouter);
apiRouter.use('/employer', requireAuth, requireRole('EMPLOYER'), requireCsrf, employerRouter);
apiRouter.use('/profile', requireAuth, requireRole('CANDIDATE'), requireCsrf, profileRouter);
apiRouter.use('/applications', requireAuth, requireRole('CANDIDATE'), requireCsrf, applicationsRouter);
apiRouter.use('/notifications', requireAuth, requireRole('CANDIDATE'), requireCsrf, notificationsRouter);
apiRouter.use('/premium', requireAuth, requireRole('CANDIDATE'), requireCsrf, premiumRouter);
apiRouter.use('/employment-outcomes', requireAuth, requireRole('CANDIDATE'), requireCsrf, employmentOutcomesRouter);
apiRouter.use('/impact', requireAuth, requireRole('CANDIDATE'), requireCsrf, careerAnalyticsRouter);

// Admin: auth endpoints are public (login is rate-limited); everything else
// requires an authenticated session + CSRF token on state-changing methods.
apiRouter.use('/admin/auth', adminAuthRouter);
apiRouter.use('/admin', requireAuth, requireRole('ADMIN', 'EDITOR'), requireCsrf, adminRouter);
