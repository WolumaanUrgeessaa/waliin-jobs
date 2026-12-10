import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { redactContactDetails, safePublicUrl } from '../../utils/publicProfileSafety.js';

export const publicCandidatesRouter = Router();

const publicCandidateWhere = {
  recruiterDiscoverable: true,
  status: 'ACTIVE' as const,
  user: { isActive: true, role: 'CANDIDATE' as const },
};

publicCandidatesRouter.get('/', async (req, res, next) => {
  try {
    const query = z.object({ q: z.string().trim().max(80).optional(), page: z.coerce.number().int().min(1).max(1000).default(1) }).parse(req.query);
    const term = query.q?.trim();
    const where = {
      ...publicCandidateWhere,
      ...(term ? { OR: [
        { headline: { contains: term, mode: 'insensitive' as const } },
        { currentTitle: { contains: term, mode: 'insensitive' as const } },
        { location: { contains: term, mode: 'insensitive' as const } },
        { skills: { some: { name: { contains: term, mode: 'insensitive' as const } } } },
        { careerInterests: { some: { name: { contains: term, mode: 'insensitive' as const } } } },
      ] } : {}),
    };
    const now = new Date();
    const featuredUser = {
      isActive: true,
      role: 'CANDIDATE' as const,
      OR: [
        { memberships: { some: { status: 'ACTIVE' as const, startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }], plan: { features: { array_contains: ['featured_candidate_visibility'] } } } } },
        { memberships: { some: { status: 'ACTIVE' as const, startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }], entitlements: { some: { feature: 'featured_candidate_visibility', isEnabled: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } } } } },
        { premiumWhitelistEntries: { some: { revokedAt: null, startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } } },
      ],
    };
    const featuredWhere = { ...where, user: { is: featuredUser } };
    const standardWhere = { AND: [where, { user: { isNot: featuredUser } }] };
    const offset = (query.page - 1) * 20;
    const [total, featuredTotal] = await Promise.all([
      prisma.candidateProfile.count({ where }),
      prisma.candidateProfile.count({ where: featuredWhere }),
    ]);
    const featuredSkip = Math.min(offset, featuredTotal);
    const featuredTake = Math.max(0, Math.min(20, featuredTotal - offset));
    const standardSkip = Math.max(0, offset - featuredTotal);
    const standardTake = 20 - featuredTake;
    const profileSelect = {
      id: true, userId: true, headline: true, currentTitle: true, location: true, yearsExperience: true,
      portfolioUrl: true, updatedAt: true,
      skills: { orderBy: { sortOrder: 'asc' as const }, take: 12, select: { name: true, level: true } },
      careerInterests: { where: { type: { in: ['CATEGORY', 'INDUSTRY', 'JOB_TITLE'] } }, orderBy: { sortOrder: 'asc' as const }, take: 8, select: { name: true, type: true } },
    } satisfies Prisma.CandidateProfileSelect;
    const [featuredProfiles, standardProfiles] = await Promise.all([
      featuredTake ? prisma.candidateProfile.findMany({ where: featuredWhere, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], skip: featuredSkip, take: featuredTake, select: profileSelect }) : [],
      standardTake ? prisma.candidateProfile.findMany({ where: standardWhere, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], skip: standardSkip, take: standardTake, select: profileSelect }) : [],
    ]);
    const profiles = [...featuredProfiles.map((profile) => ({ ...profile, isFeatured: true })), ...standardProfiles.map((profile) => ({ ...profile, isFeatured: false }))];
    const activityDate = new Date();
    activityDate.setUTCHours(0, 0, 0, 0);
    await Promise.all(profiles.map((profile) => prisma.candidateVisibilityActivity.upsert({
      where: { profileId_activityDate: { profileId: profile.id, activityDate } },
      create: { profileId: profile.id, activityDate, impressionCount: 1 },
      update: { impressionCount: { increment: 1 } },
    })));
    const data = profiles.map((profile) => ({
      ...profile,
      userId: undefined,
      headline: redactContactDetails(profile.headline),
      currentTitle: redactContactDetails(profile.currentTitle),
      location: redactContactDetails(profile.location),
      portfolioUrl: safePublicUrl(profile.portfolioUrl),
      skills: profile.skills.map((item) => ({ ...item, name: redactContactDetails(item.name) ?? '' })).filter((item) => item.name),
      careerInterests: profile.careerInterests.map((item) => ({ ...item, name: redactContactDetails(item.name) ?? '' })).filter((item) => item.name),
    }));
    res.json({ data, pagination: { page: query.page, pageSize: 20, total, totalPages: Math.ceil(total / 20), featuredTotal }, privacy: 'Only candidates who enabled recruiter discovery are listed. Featured profiles are prioritized across directory pages. Contact details, CVs, application history, and private profile data are not shared. Directory impressions are counted without visitor identifiers.' });
  } catch (error) { next(error); }
});

publicCandidatesRouter.get('/:id', async (req, res, next) => {
  try {
    const id = z.uuid().parse(req.params.id);
    const profile = await prisma.candidateProfile.findFirst({
      where: { id, ...publicCandidateWhere },
      select: {
        id: true, headline: true, summary: true, currentTitle: true, location: true,
        yearsExperience: true, portfolioUrl: true, updatedAt: true,
        skills: { orderBy: { sortOrder: 'asc' }, take: 30, select: { name: true, level: true } },
        careerInterests: { where: { type: { in: ['CATEGORY', 'INDUSTRY', 'JOB_TITLE'] } }, orderBy: { sortOrder: 'asc' }, take: 12, select: { name: true, type: true } },
        workExperiences: { orderBy: { sortOrder: 'asc' }, take: 10, select: { title: true, employer: true, location: true, description: true, startDate: true, endDate: true, isCurrent: true } },
        educations: { orderBy: { sortOrder: 'asc' }, take: 10, select: { qualification: true, fieldOfStudy: true, institution: true, startDate: true, endDate: true } },
        certifications: { orderBy: { sortOrder: 'asc' }, take: 15, select: { name: true, issuer: true, issuedAt: true } },
        projects: { orderBy: { sortOrder: 'asc' }, take: 15, select: { name: true, description: true, url: true } },
      },
    });
    if (!profile) throw new ApiError(404, 'Candidate profile not found', 'NOT_FOUND');
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    await prisma.candidateVisibilityActivity.upsert({
      where: { profileId_activityDate: { profileId: profile.id, activityDate: today } },
      create: { profileId: profile.id, activityDate: today, viewCount: 1, lastViewedAt: new Date() },
      update: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
    });
    res.json({ data: {
      ...profile,
      headline: redactContactDetails(profile.headline),
      summary: redactContactDetails(profile.summary),
      currentTitle: redactContactDetails(profile.currentTitle),
      portfolioUrl: safePublicUrl(profile.portfolioUrl),
      skills: profile.skills.map((item) => ({ ...item, name: redactContactDetails(item.name) ?? '' })).filter((item) => item.name),
      careerInterests: profile.careerInterests.map((item) => ({ ...item, name: redactContactDetails(item.name) ?? '' })).filter((item) => item.name),
      workExperiences: profile.workExperiences.map((item) => ({ ...item, title: redactContactDetails(item.title) ?? '', employer: redactContactDetails(item.employer) ?? '', location: redactContactDetails(item.location), description: redactContactDetails(item.description) })),
      educations: profile.educations.map((item) => ({ ...item, qualification: redactContactDetails(item.qualification), fieldOfStudy: redactContactDetails(item.fieldOfStudy), institution: redactContactDetails(item.institution) ?? '' })),
      certifications: profile.certifications.map((item) => ({ ...item, name: redactContactDetails(item.name) ?? '', issuer: redactContactDetails(item.issuer) })),
      projects: profile.projects.map((item) => ({ ...item, name: redactContactDetails(item.name) ?? '', description: redactContactDetails(item.description), url: safePublicUrl(item.url) })),
    }, privacy: 'This profile is visible because the candidate opted into recruiter discovery. Direct contact details, CVs and application records are not shared.' });
  } catch (error) { next(error); }
});
