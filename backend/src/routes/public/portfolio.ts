import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { redactContactDetails, safePublicUrl } from '../../utils/publicProfileSafety.js';

export const publicPortfolioRouter = Router();

const portfolioSlugSchema = z.string().min(3).max(48).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

publicPortfolioRouter.get('/:slug', async (req, res, next) => {
  try {
    const slug = portfolioSlugSchema.parse(req.params.slug);
    const profile = await prisma.candidateProfile.findFirst({
      where: {
        portfolioSlug: slug,
        portfolioVisible: true,
        user: { isActive: true, role: 'CANDIDATE' },
      },
      select: {
        headline: true,
        summary: true,
        currentTitle: true,
        location: true,
        yearsExperience: true,
        portfolioUrl: true,
        user: { select: { name: true } },
        skills: { orderBy: { sortOrder: 'asc' }, take: 50, select: { name: true, level: true } },
        workExperiences: { orderBy: { sortOrder: 'asc' }, take: 20, select: { title: true, employer: true, location: true, description: true, startDate: true, endDate: true, isCurrent: true } },
        educations: { orderBy: { sortOrder: 'asc' }, take: 20, select: { qualification: true, fieldOfStudy: true, institution: true, startDate: true, endDate: true, details: true } },
        certifications: { orderBy: { sortOrder: 'asc' }, take: 30, select: { name: true, issuer: true, credentialUrl: true, issuedAt: true, expiresAt: true } },
        projects: { orderBy: { sortOrder: 'asc' }, take: 30, select: { name: true, description: true, url: true, startDate: true, endDate: true } },
        achievements: { orderBy: { sortOrder: 'asc' }, take: 30, select: { title: true, description: true, achievedAt: true } },
        languages: { orderBy: { sortOrder: 'asc' }, take: 20, select: { name: true, level: true } },
      },
    });

    if (!profile) throw new ApiError(404, 'Portfolio not found', 'PORTFOLIO_NOT_FOUND');

    res.json({
      data: {
        name: redactContactDetails(profile.user.name),
        headline: redactContactDetails(profile.headline),
        summary: redactContactDetails(profile.summary),
        currentTitle: redactContactDetails(profile.currentTitle),
        location: redactContactDetails(profile.location),
        yearsExperience: profile.yearsExperience,
        portfolioUrl: safePublicUrl(profile.portfolioUrl),
        skills: profile.skills.map((item) => ({ ...item, name: redactContactDetails(item.name) ?? '' })).filter((item) => item.name),
        workExperiences: profile.workExperiences.map((item) => ({
          ...item,
          title: redactContactDetails(item.title) ?? '',
          employer: redactContactDetails(item.employer) ?? '',
          location: redactContactDetails(item.location),
          description: redactContactDetails(item.description),
        })),
        educations: profile.educations.map((item) => ({
          ...item,
          qualification: redactContactDetails(item.qualification),
          fieldOfStudy: redactContactDetails(item.fieldOfStudy),
          institution: redactContactDetails(item.institution) ?? '',
          details: redactContactDetails(item.details),
        })),
        certifications: profile.certifications.map((item) => ({
          ...item,
          name: redactContactDetails(item.name) ?? '',
          issuer: redactContactDetails(item.issuer),
          credentialUrl: safePublicUrl(item.credentialUrl),
        })),
        projects: profile.projects.map((item) => ({
          ...item,
          name: redactContactDetails(item.name) ?? '',
          description: redactContactDetails(item.description),
          url: safePublicUrl(item.url),
        })),
        achievements: profile.achievements.map((item) => ({
          ...item,
          title: redactContactDetails(item.title) ?? '',
          description: redactContactDetails(item.description),
        })),
        languages: profile.languages.map((item) => ({ ...item, name: redactContactDetails(item.name) ?? '' })).filter((item) => item.name),
      },
      privacy: 'This portfolio was published by its owner. Email, phone number, account details, CVs, applications, and AI activity are not included. The owner can make this page private at any time.',
    });
  } catch (error) {
    next(error);
  }
});
