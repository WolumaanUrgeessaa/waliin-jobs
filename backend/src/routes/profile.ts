import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { askCareerAssistant } from '../lib/ai.js';
import { env } from '../config/env.js';
import { ApiError } from '../middleware/errorHandler.js';
import { analyzeCvAts, buildApplicationLetter, buildCvSnapshot, matchCandidateToJob } from '../services/careerDocuments.js';
import { hasPremiumFeature } from '../services/premiumEntitlements.js';
import { evaluateInterviewAnswer, generateInterviewQuestions } from '../services/interviewCoach.js';
import { buildCareerRoadmap } from '../services/careerRoadmap.js';

export const profileRouter = Router();

const assistantLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'AI_RATE_LIMITED', message: 'AI requests are limited to 10 per minute. Try again shortly.' } },
});

const careerTypeValues = ['JOB_TITLE', 'CATEGORY', 'INDUSTRY', 'SKILL', 'DEVELOPMENT', 'GOAL', 'OTHER'] as const;

const profileSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  headline: z.string().max(200).optional(),
  summary: z.string().max(2000).optional(),
  currentTitle: z.string().max(200).optional(),
  location: z.string().max(200).optional(),
  preferredLocations: z.array(z.string().max(200)).max(10).optional(),
  yearsExperience: z.coerce.number().int().min(0).max(80).optional(),
  availability: z.string().max(200).optional(),
  portfolioUrl: z.string().max(300).optional(),
  portfolioSlug: z.string().trim().toLowerCase().min(3).max(48).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use 3–48 lowercase letters, numbers, or single hyphens.').optional(),
  portfolioVisible: z.boolean().optional(),
  linkedinUrl: z.string().max(300).optional(),
  websiteUrl: z.string().max(300).optional(),
  externalAiConsent: z.boolean().optional(),
  recruiterDiscoverable: z.boolean().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).optional(),
});

const preferenceSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(careerTypeValues),
  value: z.string().max(200).optional(),
  notes: z.string().max(500).optional(),
  sortOrder: z.coerce.number().int().min(0).max(100).optional(),
});

const assistantSchema = z.object({
  prompt: z.string().min(1).max(2500),
  jobTitle: z.string().max(200).optional(),
  vacancyDescription: z.string().max(2500).optional(),
  mode: z.enum(['career', 'summary', 'match']).default('career'),
});
const interviewQuestionsRequestSchema = z.object({
  jobId: z.uuid().optional(),
  jobTitle: z.string().trim().min(2).max(200).optional(),
  category: z.string().trim().max(120).optional(),
  experienceLevel: z.enum(['entry', 'intermediate', 'advanced']).default('intermediate'),
  questionTypes: z.array(z.enum(['technical', 'behavioral', 'situational'])).min(1).max(3).default(['behavioral', 'situational']),
  count: z.coerce.number().int().min(3).max(8).default(5),
}).refine((body) => body.jobId || body.jobTitle, { message: 'Select a vacancy or provide a job title.' });
const interviewAnswerRequestSchema = z.object({
  question: z.string().trim().min(5).max(800),
  type: z.enum(['technical', 'behavioral', 'situational']),
  answer: z.string().trim().min(20).max(4000),
  jobTitle: z.string().trim().min(2).max(200),
  experienceLevel: z.enum(['entry', 'intermediate', 'advanced']),
  evaluationCriteria: z.array(z.string().max(200)).max(6).optional(),
});

const cvSaveSchema = z.object({
  name: z.string().trim().min(1).max(200),
  template: z.enum(['classic', 'modern', 'compact']).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  notes: z.string().max(1000).nullish(),
  content: z.unknown().optional(),
  jobId: z.uuid().nullish(),
});

const letterSaveSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(12000),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  notes: z.string().max(1000).nullish(),
});
const letterGenerationSchema = z.object({ jobId: z.uuid().optional(), applicationId: z.uuid().optional(), style: z.enum(['formal', 'warm', 'concise']).default('formal') })
  .refine((body) => body.jobId || body.applicationId, { message: 'Provide an application or approved vacancy to draft a letter.' });
const letterRegenerationSchema = z.object({ style: z.enum(['formal', 'warm', 'concise']).default('formal') });

const profileInclude = {
  careerInterests: true,
  cvVersions: true,
  applicationLetters: true,
  workExperiences: true,
  educations: true,
  skills: true,
  certifications: true,
  projects: true,
  achievements: true,
  languages: true,
  user: { select: { name: true, email: true, photoUrl: true } },
} as const;

const sectionDefinitions = {
  experience: {
    schema: z.object({
      employer: z.string().trim().min(1).max(200),
      title: z.string().trim().min(1).max(200),
      location: z.string().max(200).nullish(),
      description: z.string().max(4000).nullish(),
      startDate: z.coerce.date().nullish(),
      endDate: z.coerce.date().nullish(),
      isCurrent: z.boolean().optional(),
      sortOrder: z.coerce.number().int().min(0).max(100).optional(),
    }),
  },
  education: {
    schema: z.object({
      institution: z.string().trim().min(1).max(200),
      qualification: z.string().max(200).nullish(),
      fieldOfStudy: z.string().max(200).nullish(),
      location: z.string().max(200).nullish(),
      startDate: z.coerce.date().nullish(),
      endDate: z.coerce.date().nullish(),
      details: z.string().max(2000).nullish(),
      sortOrder: z.coerce.number().int().min(0).max(100).optional(),
    }),
  },
  skill: {
    schema: z.object({
      name: z.string().trim().min(1).max(100),
      level: z.string().max(60).nullish(),
      years: z.coerce.number().int().min(0).max(80).nullish(),
      sortOrder: z.coerce.number().int().min(0).max(100).optional(),
    }),
  },
  certification: {
    schema: z.object({
      name: z.string().trim().min(1).max(200),
      issuer: z.string().max(200).nullish(),
      credentialId: z.string().max(200).nullish(),
      credentialUrl: z.string().url().max(500).nullish(),
      issuedAt: z.coerce.date().nullish(),
      expiresAt: z.coerce.date().nullish(),
      sortOrder: z.coerce.number().int().min(0).max(100).optional(),
    }),
  },
  project: {
    schema: z.object({
      name: z.string().trim().min(1).max(200),
      description: z.string().max(3000).nullish(),
      url: z.string().url().max(500).nullish(),
      startDate: z.coerce.date().nullish(),
      endDate: z.coerce.date().nullish(),
      sortOrder: z.coerce.number().int().min(0).max(100).optional(),
    }),
  },
  achievement: {
    schema: z.object({
      title: z.string().trim().min(1).max(200),
      description: z.string().max(2000).nullish(),
      achievedAt: z.coerce.date().nullish(),
      sortOrder: z.coerce.number().int().min(0).max(100).optional(),
    }),
  },
  language: {
    schema: z.object({
      name: z.string().trim().min(1).max(100),
      level: z.string().max(60).nullish(),
      sortOrder: z.coerce.number().int().min(0).max(100).optional(),
    }),
  },
} as const;

type ProfileSection = keyof typeof sectionDefinitions;

function parseSection(value: string): ProfileSection {
  if (Object.hasOwn(sectionDefinitions, value)) return value as ProfileSection;
  throw new ApiError(404, 'Profile section not found', 'NOT_FOUND');
}

function routeId(value: string | string[] | undefined): string {
  if (typeof value !== 'string') throw new ApiError(400, 'Invalid resource identifier', 'VALIDATION_ERROR');
  return value;
}

async function createSectionItem(section: ProfileSection, profileId: string, value: unknown) {
  switch (section) {
    case 'experience': return prisma.workExperience.create({ data: { ...sectionDefinitions.experience.schema.parse(value), profileId } });
    case 'education': return prisma.education.create({ data: { ...sectionDefinitions.education.schema.parse(value), profileId } });
    case 'skill': return prisma.candidateSkill.create({ data: { ...sectionDefinitions.skill.schema.parse(value), profileId } });
    case 'certification': return prisma.certification.create({ data: { ...sectionDefinitions.certification.schema.parse(value), profileId } });
    case 'project': return prisma.candidateProject.create({ data: { ...sectionDefinitions.project.schema.parse(value), profileId } });
    case 'achievement': return prisma.achievement.create({ data: { ...sectionDefinitions.achievement.schema.parse(value), profileId } });
    case 'language': return prisma.candidateLanguage.create({ data: { ...sectionDefinitions.language.schema.parse(value), profileId } });
  }
}

async function updateSectionItem(section: ProfileSection, profileId: string, id: string, value: unknown) {
  switch (section) {
    case 'experience': {
      const item = await prisma.workExperience.findFirst({ where: { id, profileId } });
      return item ? prisma.workExperience.update({ where: { id }, data: sectionDefinitions.experience.schema.partial().parse(value) }) : null;
    }
    case 'education': {
      const item = await prisma.education.findFirst({ where: { id, profileId } });
      return item ? prisma.education.update({ where: { id }, data: sectionDefinitions.education.schema.partial().parse(value) }) : null;
    }
    case 'skill': {
      const item = await prisma.candidateSkill.findFirst({ where: { id, profileId } });
      return item ? prisma.candidateSkill.update({ where: { id }, data: sectionDefinitions.skill.schema.partial().parse(value) }) : null;
    }
    case 'certification': {
      const item = await prisma.certification.findFirst({ where: { id, profileId } });
      return item ? prisma.certification.update({ where: { id }, data: sectionDefinitions.certification.schema.partial().parse(value) }) : null;
    }
    case 'project': {
      const item = await prisma.candidateProject.findFirst({ where: { id, profileId } });
      return item ? prisma.candidateProject.update({ where: { id }, data: sectionDefinitions.project.schema.partial().parse(value) }) : null;
    }
    case 'achievement': {
      const item = await prisma.achievement.findFirst({ where: { id, profileId } });
      return item ? prisma.achievement.update({ where: { id }, data: sectionDefinitions.achievement.schema.partial().parse(value) }) : null;
    }
    case 'language': {
      const item = await prisma.candidateLanguage.findFirst({ where: { id, profileId } });
      return item ? prisma.candidateLanguage.update({ where: { id }, data: sectionDefinitions.language.schema.partial().parse(value) }) : null;
    }
  }
}

async function deleteSectionItem(section: ProfileSection, profileId: string, id: string): Promise<boolean> {
  switch (section) {
    case 'experience': {
      const item = await prisma.workExperience.findFirst({ where: { id, profileId } });
      if (!item) return false;
      await prisma.workExperience.delete({ where: { id } });
      return true;
    }
    case 'education': {
      const item = await prisma.education.findFirst({ where: { id, profileId } });
      if (!item) return false;
      await prisma.education.delete({ where: { id } });
      return true;
    }
    case 'skill': {
      const item = await prisma.candidateSkill.findFirst({ where: { id, profileId } });
      if (!item) return false;
      await prisma.candidateSkill.delete({ where: { id } });
      return true;
    }
    case 'certification': {
      const item = await prisma.certification.findFirst({ where: { id, profileId } });
      if (!item) return false;
      await prisma.certification.delete({ where: { id } });
      return true;
    }
    case 'project': {
      const item = await prisma.candidateProject.findFirst({ where: { id, profileId } });
      if (!item) return false;
      await prisma.candidateProject.delete({ where: { id } });
      return true;
    }
    case 'achievement': {
      const item = await prisma.achievement.findFirst({ where: { id, profileId } });
      if (!item) return false;
      await prisma.achievement.delete({ where: { id } });
      return true;
    }
    case 'language': {
      const item = await prisma.candidateLanguage.findFirst({ where: { id, profileId } });
      if (!item) return false;
      await prisma.candidateLanguage.delete({ where: { id } });
      return true;
    }
  }
}

async function getCandidateJob(jobId: string) {
  const job = await prisma.job.findFirst({
    where: { id: jobId, status: 'ACTIVE', reviewStatus: 'APPROVED' },
    select: {
      id: true,
      title: true,
      employerName: true,
      descriptionText: true,
      experienceLevel: true,
      category: { select: { name: true } },
    },
  });
  if (!job) throw new ApiError(404, 'Active vacancy not found', 'JOB_NOT_FOUND');
  return job;
}

function ensureJsonSize(content: unknown): void {
  if (content === undefined) return;
  const serialized = JSON.stringify(content);
  if (serialized.length > 100_000) throw new ApiError(400, 'Document content exceeds the 100 KB limit', 'DOCUMENT_TOO_LARGE');
}

async function recordAiUsage(input: {
  profileId: string;
  userId: string;
  operation: string;
  request: unknown;
  result: Awaited<ReturnType<typeof askCareerAssistant>>;
}): Promise<void> {
  const { result } = input;
  const tokenUsage = result.tokenUsage;
  const totalTokens = tokenUsage?.totalTokens ?? (tokenUsage?.inputTokens !== undefined || tokenUsage?.outputTokens !== undefined
    ? (tokenUsage.inputTokens ?? 0) + (tokenUsage.outputTokens ?? 0)
    : undefined);
  const requestSummary = JSON.stringify(input.request);
  const requestShape = input.request && typeof input.request === 'object' && !Array.isArray(input.request)
    ? Object.keys(input.request as Record<string, unknown>).sort()
    : typeof input.request;
  await prisma.aiUsageLog.create({
    data: {
      profileId: input.profileId,
      userId: input.userId,
      provider: result.provider,
      model: result.model ?? 'unavailable',
      operation: input.operation.slice(0, 100),
      requestHash: createHash('sha256').update(JSON.stringify({ operation: input.operation, requestShape, length: requestSummary.length })).digest('hex'),
      status: result.ok ? 'SUCCESS' : 'ERROR',
      tokenEstimate: totalTokens === undefined ? null : Math.max(0, Math.min(1_000_000, Math.trunc(totalTokens))),
      safeMetadata: {
        retryable: result.retryable ?? false,
        fallbackEligible: result.fallbackEligible ?? false,
        inputTokens: tokenUsage?.inputTokens ?? null,
        outputTokens: tokenUsage?.outputTokens ?? null,
      },
    },
  });
}

async function enforceDailyAiLimit(userId: string): Promise<void> {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const count = await prisma.aiUsageLog.count({ where: { userId, createdAt: { gte: since } } });
  if (count >= env.AI_DAILY_REQUEST_LIMIT) {
    throw new ApiError(429, 'Daily AI request limit reached. Try again after the daily limit resets.', 'AI_DAILY_LIMIT_REACHED');
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

function cvHtml(content: unknown, title: string, template: string): string {
  const json = content && typeof content === 'object' ? content as Record<string, unknown> : {};
  const candidate = (json.candidate && typeof json.candidate === 'object' ? json.candidate : {}) as Record<string, unknown>;
  const text = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  const heading = (value: unknown) => `<h2>${escapeHtml(value)}</h2>`;
  const period = (record: Record<string, unknown>) => {
    const date = (value: unknown) => {
      if (!value) return '';
      const parsed = new Date(String(value));
      return Number.isNaN(parsed.getTime()) ? text(value) : parsed.toLocaleDateString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    };
    const start = date(record.startDate ?? record.issuedAt ?? record.achievedAt);
    const end = record.isCurrent ? 'Present' : date(record.endDate ?? record.expiresAt);
    return [start, end].filter(Boolean).join(' – ');
  };
  const listSection = (label: string, value: unknown) => {
    if (!Array.isArray(value) || value.length === 0) return '';
    const rows = value.map((item) => {
      const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
      const primary = record.title ?? record.name ?? record.qualification ?? record.employer ?? '';
      const secondary = [record.employer, record.institution, record.fieldOfStudy, record.issuer, record.location]
        .map(text).filter((value) => value && value !== text(primary));
      const description = record.description ?? record.details ?? '';
      const extra = [record.level, record.years ? `${record.years} years` : '', record.credentialId]
        .map(text).filter(Boolean);
      const details = [period(record), ...extra].filter(Boolean).join(' · ');
      return `<li><div class="item-heading"><strong>${escapeHtml(primary)}</strong>${details ? `<span>${escapeHtml(details)}</span>` : ''}</div>${secondary.length ? `<p class="item-meta">${escapeHtml([...new Set(secondary)].join(' · '))}</p>` : ''}${description ? `<p>${escapeHtml(description)}</p>` : ''}</li>`;
    }).join('');
    return `${heading(label)}<ul>${rows}</ul>`;
  };
  const links = [candidate.portfolioUrl, candidate.linkedinUrl, candidate.websiteUrl]
    .map(text).filter(Boolean).map((value) => `<span>${escapeHtml(value)}</span>`).join('<span class="separator"> · </span>');
  const styles: Record<string, string> = {
    classic: 'body{font-family:Georgia,"Times New Roman",serif}header{border-bottom:2px solid #195b72}h2{color:#195b72}',
    modern: 'body{font-family:Arial,sans-serif}header{border-left:5px solid #d56a32;padding-left:16px}h1{color:#174c61}h2{color:#174c61}',
    compact: 'body{font-family:Arial,sans-serif;font-size:10pt;line-height:1.35}h1{font-size:21pt}h2{margin:14px 0 5px}li{margin:4px 0}header{border-bottom:1px solid #195b72}',
  };
  const templateStyle = styles[template] ?? styles.classic;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title><style>*{box-sizing:border-box}body{font:11pt/1.5 Georgia,serif;color:#17212b;max-width:760px;margin:36px auto;padding:0 28px}h1{font-size:25pt;margin:0}h2{font-size:12pt;text-transform:uppercase;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:22px 0 8px;break-after:avoid}p{margin:4px 0}ul{list-style:none;padding:0;margin:6px 0}li{margin:9px 0;break-inside:avoid}.item-heading{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 16px}.item-heading span,.item-meta,.contact,.document-title{color:#475569}.item-meta{font-size:10pt}header{padding-bottom:12px;break-inside:avoid}.document-title{font-size:9pt;margin:0 0 12px}button{position:fixed;right:20px;top:20px;padding:8px 14px;background:#195b72;color:white;border:0;border-radius:4px;cursor:pointer}${templateStyle}@page{size:A4;margin:18mm 17mm 20mm} @media print{body{margin:0;padding:0;max-width:none}button{display:none}h2,li{orphans:3;widows:3}}</style></head><body><button onclick="window.print()">Print / Save PDF</button><p class="document-title">${escapeHtml(title)}</p><header><h1>${escapeHtml(candidate.name || title)}</h1>${candidate.headline ? `<p>${escapeHtml(candidate.headline)}</p>` : ''}<p class="contact">${escapeHtml([candidate.contactEmail, candidate.location].filter(Boolean).join(' · '))}</p>${links ? `<p class="contact">${links}</p>` : ''}</header>${candidate.summary ? `${heading('Professional summary')}<p>${escapeHtml(candidate.summary)}</p>` : ''}${listSection('Skills',json.skills)}${listSection('Experience',json.experience)}${listSection('Education',json.education)}${listSection('Certifications',json.certifications)}${listSection('Projects',json.projects)}${listSection('Achievements',json.achievements)}${listSection('Languages',json.languages)}</body></html>`;
}

function getProfileCompleteness(profile: Record<string, unknown>) {
  const required: Array<[string, string]> = [
    ['headline', 'Professional headline'],
    ['summary', 'Professional summary'],
    ['currentTitle', 'Current title'],
    ['location', 'Location'],
    ['yearsExperience', 'Years of experience'],
    ['availability', 'Availability'],
    ['workExperiences', 'Work experience'],
    ['educations', 'Education'],
    ['skills', 'Skills'],
    ['certifications', 'Certifications'],
    ['careerInterests', 'Career interests'],
  ];
  const missing = required.filter(([key]) => {
    const value = profile[key];
    return Array.isArray(value) ? value.length === 0 : value === null || value === undefined || value === '';
  }).map(([, label]) => label);
  return { score: Math.round(((required.length - missing.length) / required.length) * 100), missing };
}

async function getOrCreateProfile(userId: string) {
  const profile = await prisma.candidateProfile.findUnique({
    where: { userId },
    include: profileInclude,
  });

  if (profile) {
    return profile;
  }
  throw new ApiError(404, 'Candidate profile not found', 'PROFILE_NOT_FOUND');
}

profileRouter.get('/', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    res.json({
      data: {
        ...profile,
        completeness: getProfileCompleteness(profile as unknown as Record<string, unknown>).score,
        missingInformation: getProfileCompleteness(profile as unknown as Record<string, unknown>).missing,
      },
    });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/', async (req, res, next) => {
  try {
    const payload = profileSchema.parse(req.body);
    if (payload.portfolioSlug) {
      const existing = await prisma.candidateProfile.findUnique({ where: { portfolioSlug: payload.portfolioSlug }, select: { userId: true } });
      if (existing && existing.userId !== req.user!.id) throw new ApiError(409, 'That portfolio URL is already in use.', 'PORTFOLIO_SLUG_UNAVAILABLE');
    }
    if (payload.portfolioVisible && !payload.portfolioSlug) {
      const existing = await prisma.candidateProfile.findUnique({ where: { userId: req.user!.id }, select: { portfolioSlug: true } });
      if (!existing?.portfolioSlug) throw new ApiError(400, 'Choose a portfolio URL before publishing.', 'PORTFOLIO_SLUG_REQUIRED');
    }
    const { name, ...profilePayload } = payload;
    const profile = await prisma.$transaction(async (tx) => {
      if (name !== undefined) await tx.user.update({ where: { id: req.user!.id }, data: { name } });
      return tx.candidateProfile.upsert({
        where: { userId: req.user!.id },
        update: profilePayload,
        create: { userId: req.user!.id, ...profilePayload },
        include: profileInclude,
      });
    });

    res.status(201).json({
      data: {
        ...profile,
        completeness: getProfileCompleteness(profile as unknown as Record<string, unknown>).score,
        missingInformation: getProfileCompleteness(profile as unknown as Record<string, unknown>).missing,
      },
    });
  } catch (error) {
    next(error);
  }
});

profileRouter.patch('/', async (req, res, next) => {
  try {
    const payload = profileSchema.partial().parse(req.body);
    if (payload.portfolioVisible === true && !payload.portfolioSlug) {
      const existing = await prisma.candidateProfile.findUnique({ where: { userId: req.user!.id }, select: { portfolioSlug: true } });
      if (!existing?.portfolioSlug) throw new ApiError(400, 'Choose a portfolio URL before publishing.', 'PORTFOLIO_SLUG_REQUIRED');
    }
    if (payload.portfolioSlug) {
      const existing = await prisma.candidateProfile.findUnique({ where: { portfolioSlug: payload.portfolioSlug }, select: { userId: true } });
      if (existing && existing.userId !== req.user!.id) throw new ApiError(409, 'That portfolio URL is already in use.', 'PORTFOLIO_SLUG_UNAVAILABLE');
    }
    const { name, ...profilePayload } = payload;
    const profile = await prisma.$transaction(async (tx) => {
      if (name !== undefined) await tx.user.update({ where: { id: req.user!.id }, data: { name } });
      return tx.candidateProfile.upsert({
        where: { userId: req.user!.id },
        update: profilePayload,
        create: { userId: req.user!.id, ...profilePayload },
        include: profileInclude,
      });
    });

    res.json({
      data: {
        ...profile,
        completeness: getProfileCompleteness(profile as unknown as Record<string, unknown>).score,
        missingInformation: getProfileCompleteness(profile as unknown as Record<string, unknown>).missing,
      },
    });
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/visibility/analytics', async (req, res, next) => {
  try {
    const profile = await prisma.candidateProfile.findUnique({ where: { userId: req.user!.id }, select: { id: true, recruiterDiscoverable: true } });
    if (!profile) throw new ApiError(404, 'Candidate profile not found', 'PROFILE_NOT_FOUND');
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - 29);
    const activity = await prisma.candidateVisibilityActivity.findMany({ where: { profileId: profile.id, activityDate: { gte: start } }, orderBy: { activityDate: 'asc' } });
    const byDay = new Map(activity.map((item) => [item.activityDate.toISOString().slice(0, 10), { views: item.viewCount, impressions: item.impressionCount }]));
    const daily = Array.from({ length: 30 }, (_, index) => {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + index);
      const day = date.toISOString().slice(0, 10);
      const totals = byDay.get(day);
      return { date: day, views: totals?.views ?? 0, impressions: totals?.impressions ?? 0 };
    });
    res.json({ data: {
      recruiterDiscoverable: profile.recruiterDiscoverable,
      totalViews30Days: daily.reduce((total, item) => total + item.views, 0),
      totalImpressions30Days: daily.reduce((total, item) => total + item.impressions, 0),
      daily,
    } });
  } catch (error) { next(error); }
});

profileRouter.delete('/', async (req, res, next) => {
  try {
    await prisma.candidateProfile.delete({ where: { userId: req.user!.id } });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

/* PUT /profile/photo — upload a cropped profile photo as a data URL.
 * The frontend crops the image client-side (canvas), converts it to a JPEG
 * data URL, and sends it here. We store it directly on the User record. */
const photoSchema = z.object({
  photo: z
    .string()
    .min(1, 'Photo is required')
    .max(500_000, 'Photo is too large (max ~375 KB encoded)')
    .refine((v) => v.startsWith('data:image/'), 'Must be an image data URL'),
});

profileRouter.put('/photo', async (req, res, next) => {
  try {
    const body = photoSchema.parse(req.body);
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { photoUrl: body.photo },
    });
    res.json({ photoUrl: body.photo });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/sections/:section', async (req, res, next) => {
  try {
    const section = parseSection(req.params.section);
    const profile = await getOrCreateProfile(req.user!.id);
    const item = await createSectionItem(section, profile.id, req.body);
    res.status(201).json({ data: item });
  } catch (error) {
    next(error);
  }
});

profileRouter.patch('/sections/:section/:id', async (req, res, next) => {
  try {
    const section = parseSection(req.params.section);
    const profile = await getOrCreateProfile(req.user!.id);
    const updated = await updateSectionItem(section, profile.id, routeId(req.params.id), req.body);
    if (!updated) throw new ApiError(404, 'Profile item not found', 'NOT_FOUND');
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

profileRouter.delete('/sections/:section/:id', async (req, res, next) => {
  try {
    const section = parseSection(req.params.section);
    const profile = await getOrCreateProfile(req.user!.id);
    const deleted = await deleteSectionItem(section, profile.id, routeId(req.params.id));
    if (!deleted) throw new ApiError(404, 'Profile item not found', 'NOT_FOUND');
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/cvs', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    res.json({ data: profile.cvVersions });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/cvs/generate', async (req, res, next) => {
  try {
    const body = z.object({
      name: z.string().trim().min(1).max(200).default('My CV'),
      template: z.enum(['classic', 'modern', 'compact']).default('classic'),
      jobId: z.uuid().optional(),
    }).parse(req.body);
    const profile = await getOrCreateProfile(req.user!.id);
    const job = body.jobId ? await getCandidateJob(body.jobId) : undefined;
    const content = buildCvSnapshot(profile as never, job);
    const cv = await prisma.curriculumVitae.create({
      data: {
        profileId: profile.id,
        jobId: job?.id,
        name: body.name,
        template: body.template,
        content,
      },
    });
    res.status(201).json({ data: cv });
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/cvs/:id', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    const cv = await prisma.curriculumVitae.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!cv) throw new ApiError(404, 'CV not found', 'NOT_FOUND');
    res.json({ data: cv });
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/cvs/:id/export', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    const cv = await prisma.curriculumVitae.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!cv) throw new ApiError(404, 'CV not found', 'NOT_FOUND');
    res.type('html').send(cvHtml(cv.content, cv.name, cv.template));
  } catch (error) {
    next(error);
  }
});

profileRouter.patch('/cvs/:id', async (req, res, next) => {
  try {
    const body = cvSaveSchema.partial().parse(req.body);
    ensureJsonSize(body.content);
    const profile = await getOrCreateProfile(req.user!.id);
    const cv = await prisma.curriculumVitae.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!cv) throw new ApiError(404, 'CV not found', 'NOT_FOUND');
    const updated = await prisma.curriculumVitae.update({
      where: { id: cv.id },
      data: {
        name: body.name,
        template: body.template,
        status: body.status,
        notes: body.notes,
        ...(body.content !== undefined ? { content: body.content as never } : {}),
      },
    });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/cvs/:id/ai-suggestion', assistantLimiter, async (req, res, next) => {
  try {
    const body = z.object({ section: z.enum(['summary', 'experience']), text: z.string().min(1).max(2500) }).parse(req.body);
    const profile = await getOrCreateProfile(req.user!.id);
    if (!profile.externalAiConsent) throw new ApiError(403, 'Enable external AI processing in your profile before using AI assistance.', 'AI_CONSENT_REQUIRED');
    const cv = await prisma.curriculumVitae.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!cv) throw new ApiError(404, 'CV not found', 'NOT_FOUND');
    await enforceDailyAiLimit(req.user!.id);
    const result = await askCareerAssistant({
      operation: 'cv_content_suggestion',
      prompt: `Suggest an editable improvement to this ${body.section}. Preserve the facts exactly; do not add skills, numbers, job duties, or credentials. Return only suggested text.\n\n${body.text}`,
      context: { currentTitle: profile.currentTitle, headline: profile.headline },
    });
    await recordAiUsage({
      profileId: profile.id,
      userId: req.user!.id,
      operation: 'cv_content_suggestion',
      request: { section: body.section, text: body.text },
      result,
    });
    res.json({ data: { ...result, saved: false, verified: false } });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/cvs/:id/ats-analysis', async (req, res, next) => {
  try {
    const body = z.object({ jobId: z.uuid().optional() }).parse(req.body);
    const userId = req.user!.id;
    if (!await hasPremiumFeature(userId, 'advanced_cv_optimization')) {
      throw new ApiError(403, 'CV vacancy analysis requires the Advanced CV Optimization entitlement.', 'PREMIUM_FEATURE_REQUIRED');
    }
    const profile = await getOrCreateProfile(userId);
    const cv = await prisma.curriculumVitae.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!cv) throw new ApiError(404, 'CV not found', 'NOT_FOUND');
    const jobId = body.jobId ?? cv.jobId ?? undefined;
    if (!jobId) throw new ApiError(400, 'Select an approved vacancy to analyze this CV against.', 'JOB_REQUIRED');
    const job = await getCandidateJob(jobId);
    res.json({ data: analyzeCvAts(cv.content, job) });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/cvs/:id/regenerate', async (req, res, next) => {
  try {
    const body = z.object({ jobId: z.uuid().optional() }).parse(req.body);
    const profile = await getOrCreateProfile(req.user!.id);
    const cv = await prisma.curriculumVitae.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!cv) throw new ApiError(404, 'CV not found', 'NOT_FOUND');
    const job = body.jobId ? await getCandidateJob(body.jobId) : cv.jobId ? await getCandidateJob(cv.jobId) : undefined;
    const content = buildCvSnapshot(profile as never, job);
    const updated = await prisma.curriculumVitae.update({
      where: { id: cv.id },
      data: { content, jobId: job?.id ?? null },
    });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

profileRouter.delete('/cvs/:id', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    const cv = await prisma.curriculumVitae.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!cv) throw new ApiError(404, 'CV not found', 'NOT_FOUND');
    await prisma.curriculumVitae.delete({ where: { id: cv.id } });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/letters', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    const letters = await prisma.applicationLetter.findMany({
      where: { profileId: profile.id },
      include: { job: { select: { id: true, slug: true, title: true, employerName: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ data: letters });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/letters/generate', async (req, res, next) => {
  try {
    const body = letterGenerationSchema.parse(req.body);
    const profile = await getOrCreateProfile(req.user!.id);
    const application = body.applicationId ? await prisma.jobApplication.findFirst({
      where: { id: body.applicationId, profileId: profile.id },
      select: {
        id: true,
        jobId: true,
        job: { select: { id: true, title: true, employerName: true, descriptionText: true, experienceLevel: true, category: { select: { name: true } } } },
      },
    }) : null;
    if (body.applicationId && !application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    if (application && body.jobId && application.jobId !== body.jobId) {
      throw new ApiError(400, 'The selected vacancy does not match this application.', 'APPLICATION_JOB_MISMATCH');
    }
    const job = application?.job ?? await getCandidateJob(body.jobId!);
    const generated = buildApplicationLetter(profile as never, job, body.style);
    const letter = await prisma.applicationLetter.create({
      data: {
        profileId: profile.id,
        jobId: job.id,
        applicationId: application?.id,
        title: `Application for ${job.title}`,
        content: generated.content,
        notes: generated.missingInformation.length ? `Missing information: ${generated.missingInformation.join(' ')}` : null,
      },
    });
    res.status(201).json({ data: { ...letter, missingInformation: generated.missingInformation, match: generated.match } });
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/letters/:id', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    const letter = await prisma.applicationLetter.findFirst({
      where: { id: routeId(req.params.id), profileId: profile.id },
      include: { job: { select: { id: true, slug: true, title: true, employerName: true } } },
    });
    if (!letter) throw new ApiError(404, 'Application letter not found', 'NOT_FOUND');
    res.json({ data: letter });
  } catch (error) {
    next(error);
  }
});

profileRouter.patch('/letters/:id', async (req, res, next) => {
  try {
    const body = letterSaveSchema.partial().parse(req.body);
    const profile = await getOrCreateProfile(req.user!.id);
    const letter = await prisma.applicationLetter.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!letter) throw new ApiError(404, 'Application letter not found', 'NOT_FOUND');
    const updated = await prisma.applicationLetter.update({ where: { id: letter.id }, data: body });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/letters/:id/ai-suggestion', assistantLimiter, async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    if (!profile.externalAiConsent) throw new ApiError(403, 'Enable external AI processing in your profile before using AI assistance.', 'AI_CONSENT_REQUIRED');
    const letter = await prisma.applicationLetter.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!letter) throw new ApiError(404, 'Application letter not found', 'NOT_FOUND');
    await enforceDailyAiLimit(req.user!.id);
    const job = letter.jobId ? await getCandidateJob(letter.jobId) : null;
    const result = await askCareerAssistant({
      operation: 'application_letter_suggestion',
      prompt: `Improve this application letter for clarity and professionalism without adding facts. Use only its existing claims. Return only suggested text.\n\n${letter.content}`,
      context: { jobTitle: job?.title, employer: job?.employerName },
    });
    await recordAiUsage({
      profileId: profile.id,
      userId: req.user!.id,
      operation: 'application_letter_suggestion',
      request: { letterId: letter.id, jobId: letter.jobId },
      result,
    });
    res.json({ data: { ...result, saved: false, verified: false } });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/letters/:id/regenerate', async (req, res, next) => {
  try {
    const body = letterRegenerationSchema.parse(req.body ?? {});
    const profile = await getOrCreateProfile(req.user!.id);
    const letter = await prisma.applicationLetter.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!letter?.jobId) throw new ApiError(404, 'Application letter vacancy not found', 'NOT_FOUND');
    const linkedApplication = letter.applicationId ? await prisma.jobApplication.findFirst({
      where: { id: letter.applicationId, profileId: profile.id },
      select: { job: { select: { id: true, title: true, employerName: true, descriptionText: true, experienceLevel: true, category: { select: { name: true } } } } },
    }) : null;
    if (letter.applicationId && !linkedApplication) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    const job = linkedApplication?.job ?? await getCandidateJob(letter.jobId);
    const generated = buildApplicationLetter(profile as never, job, body.style);
    const updated = await prisma.applicationLetter.update({
      where: { id: letter.id },
      data: {
        content: generated.content,
        notes: generated.missingInformation.length ? `Missing information: ${generated.missingInformation.join(' ')}` : null,
      },
    });
    res.json({ data: { ...updated, missingInformation: generated.missingInformation, match: generated.match } });
  } catch (error) {
    next(error);
  }
});

profileRouter.delete('/letters/:id', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    const letter = await prisma.applicationLetter.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!letter) throw new ApiError(404, 'Application letter not found', 'NOT_FOUND');
    await prisma.applicationLetter.delete({ where: { id: letter.id } });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/jobs/:jobId/match', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    const job = await getCandidateJob(routeId(req.params.jobId));
    res.json({ data: matchCandidateToJob(profile as never, job) });
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/jobs/recommendations', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    const jobs = await prisma.job.findMany({
      where: {
        status: 'ACTIVE',
        reviewStatus: 'APPROVED',
        applications: { none: { profileId: profile.id } },
      },
      orderBy: [{ postedAt: 'desc' }, { createdAt: 'desc' }],
      take: 200,
      select: {
        id: true,
        slug: true,
        title: true,
        employerName: true,
        locationText: true,
        experienceLevel: true,
        postedAt: true,
        deadlineAt: true,
        employmentType: true,
        category: { select: { name: true } },
        descriptionText: true,
      },
    });
    const data = jobs.map((job) => ({
      job: {
        id: job.id,
        slug: job.slug,
        title: job.title,
        employerName: job.employerName,
        locationText: job.locationText,
        experienceLevel: job.experienceLevel,
        postedAt: job.postedAt,
        deadlineAt: job.deadlineAt,
        employmentType: job.employmentType,
        categoryName: job.category?.name ?? null,
      },
      match: matchCandidateToJob(profile as never, job),
    })).filter(({ match }) => match.score > 15 || match.relevantInterests.length > 0)
      .sort((left, right) => right.match.score - left.match.score ||
        (right.job.postedAt?.getTime() ?? 0) - (left.job.postedAt?.getTime() ?? 0))
      .slice(0, 5);
    res.json({ data, method: 'Top five active approved vacancies, ranked by the same explainable profile-to-job heuristic. Applied vacancies are excluded.' });
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/career-roadmap', async (req, res, next) => {
  try {
    const query = z.object({ jobId: z.uuid().optional() }).parse(req.query);
    const profile = await getOrCreateProfile(req.user!.id);
    const jobs = await prisma.job.findMany({
      where: { status: 'ACTIVE', reviewStatus: 'APPROVED' },
      orderBy: [{ postedAt: 'desc' }, { createdAt: 'desc' }],
      take: 200,
      select: {
        id: true, slug: true, title: true, employerName: true, locationText: true,
        experienceLevel: true, postedAt: true, descriptionText: true,
        category: { select: { name: true } },
      },
    });
    const scored = jobs.map((job) => ({ job, match: matchCandidateToJob(profile as never, job) }))
      .sort((left, right) => right.match.score - left.match.score ||
        (right.job.postedAt?.getTime() ?? 0) - (left.job.postedAt?.getTime() ?? 0));
    const targets = scored.slice(0, 10);

    let selected = query.jobId ? scored.find(({ job }) => job.id === query.jobId) : targets[0];
    if (query.jobId && !selected) {
      const job = await prisma.job.findFirst({
        where: { id: query.jobId, status: 'ACTIVE', reviewStatus: 'APPROVED' },
        select: {
          id: true, slug: true, title: true, employerName: true, locationText: true,
          experienceLevel: true, postedAt: true, descriptionText: true,
          category: { select: { name: true } },
        },
      });
      if (!job) throw new ApiError(404, 'Active approved vacancy not found', 'JOB_NOT_FOUND');
      selected = { job, match: matchCandidateToJob(profile as never, job) };
    }

    res.json({ data: {
      targets: targets.map(({ job, match }) => ({
        id: job.id, slug: job.slug, title: job.title, employerName: job.employerName,
        locationText: job.locationText, matchScore: match.score,
      })),
      roadmap: selected ? buildCareerRoadmap({
        currentTitle: profile.currentTitle,
        yearsExperience: profile.yearsExperience,
        target: selected.job,
        match: selected.match,
      }) : null,
    } });
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/preferences', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    res.json({ data: profile.careerInterests });
  } catch (error) {
    next(error);
  }
});

profileRouter.post('/preferences', async (req, res, next) => {
  try {
    const payload = preferenceSchema.parse(req.body);
    const profile = await getOrCreateProfile(req.user!.id);
    const item = await prisma.careerInterest.create({
      data: {
        profileId: profile.id,
        name: payload.name,
        type: payload.type,
        value: payload.value,
        notes: payload.notes,
        sortOrder: payload.sortOrder,
      },
    });

    res.status(201).json({ data: item });
  } catch (error) {
    next(error);
  }
});

profileRouter.patch('/preferences/:id', async (req, res, next) => {
  try {
    const payload = preferenceSchema.partial().parse(req.body);
    const profile = await getOrCreateProfile(req.user!.id);
    const item = await prisma.careerInterest.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!item) {
      throw new ApiError(404, 'Career preference not found', 'NOT_FOUND');
    }
    const updated = await prisma.careerInterest.update({
      where: { id: item.id },
      data: payload,
    });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

profileRouter.delete('/preferences/:id', async (req, res, next) => {
  try {
    const profile = await getOrCreateProfile(req.user!.id);
    const item = await prisma.careerInterest.findFirst({ where: { id: routeId(req.params.id), profileId: profile.id } });
    if (!item) {
      throw new ApiError(404, 'Career preference not found', 'NOT_FOUND');
    }
    await prisma.careerInterest.delete({ where: { id: item.id } });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

profileRouter.get('/interview-coach/jobs', async (_req, res, next) => {
  try {
    const jobs = await prisma.job.findMany({
      where: { status: 'ACTIVE', reviewStatus: 'APPROVED' },
      orderBy: [{ postedAt: 'desc' }, { createdAt: 'desc' }],
      take: 100,
      select: { id: true, title: true, category: { select: { name: true } }, experienceLevel: true },
    });
    res.json({ data: jobs });
  } catch (error) { next(error); }
});

profileRouter.post('/interview-coach/questions', assistantLimiter, async (req, res, next) => {
  try {
    const payload = interviewQuestionsRequestSchema.parse(req.body);
    if (!await hasPremiumFeature(req.user!.id, 'interview_preparation')) {
      throw new ApiError(403, 'AI interview coaching requires the Interview Preparation entitlement.', 'PREMIUM_FEATURE_REQUIRED');
    }
    const profile = await getOrCreateProfile(req.user!.id);
    if (!profile.externalAiConsent) throw new ApiError(403, 'Enable external AI processing in your profile before using AI coaching.', 'AI_CONSENT_REQUIRED');
    await enforceDailyAiLimit(req.user!.id);
    const job = payload.jobId ? await getCandidateJob(payload.jobId) : undefined;
    const jobTitle = job?.title ?? payload.jobTitle!;
    const category = job?.category?.name ?? payload.category ?? null;
    const context = {
      jobTitle,
      jobDescription: job?.descriptionText ?? null,
      category,
      experienceLevel: payload.experienceLevel,
      questionTypes: payload.questionTypes,
      count: payload.count,
      profile: {
        headline: profile.headline,
        currentTitle: profile.currentTitle,
        yearsExperience: profile.yearsExperience,
        skills: profile.skills.slice(0, 20).map((skill) => skill.name),
        experienceTitles: profile.workExperiences.slice(0, 10).map((experience) => experience.title),
      },
    };
    const result = await generateInterviewQuestions(context);
    await recordAiUsage({ profileId: profile.id, userId: req.user!.id, operation: 'interview_questions', request: { jobId: job?.id ?? null, jobTitle, category, experienceLevel: payload.experienceLevel, questionTypes: payload.questionTypes, count: payload.count }, result: result.result });
    res.json({ data: { ok: result.ok, questions: result.ok ? result.data.questions : undefined, message: result.ok ? result.result.message : result.result.message } });
  } catch (error) { next(error); }
});

profileRouter.post('/interview-coach/evaluate', assistantLimiter, async (req, res, next) => {
  try {
    const payload = interviewAnswerRequestSchema.parse(req.body);
    if (!await hasPremiumFeature(req.user!.id, 'interview_preparation')) {
      throw new ApiError(403, 'AI interview coaching requires the Interview Preparation entitlement.', 'PREMIUM_FEATURE_REQUIRED');
    }
    const profile = await getOrCreateProfile(req.user!.id);
    if (!profile.externalAiConsent) throw new ApiError(403, 'Enable external AI processing in your profile before using AI coaching.', 'AI_CONSENT_REQUIRED');
    await enforceDailyAiLimit(req.user!.id);
    const result = await evaluateInterviewAnswer(payload);
    await recordAiUsage({ profileId: profile.id, userId: req.user!.id, operation: 'interview_answer_feedback', request: { question: payload.question, type: payload.type, answer: payload.answer, jobTitle: payload.jobTitle, experienceLevel: payload.experienceLevel }, result: result.result });
    res.json({ data: { ok: result.ok, feedback: result.ok ? result.data : undefined, message: result.ok ? result.result.message : result.result.message } });
  } catch (error) { next(error); }
});

profileRouter.post('/assistant', assistantLimiter, async (req, res, next) => {
  try {
    const payload = assistantSchema.parse(req.body);
    const profile = await getOrCreateProfile(req.user!.id);
    if (!profile.externalAiConsent) {
      throw new ApiError(403, 'Enable external AI processing in your profile before using AI assistance.', 'AI_CONSENT_REQUIRED');
    }
    await enforceDailyAiLimit(req.user!.id);
    const context = {
      headline: profile.headline,
      summary: profile.summary,
      currentTitle: profile.currentTitle,
      experience: profile.yearsExperience,
      interests: profile.careerInterests.map((item) => ({ name: item.name, type: item.type, value: item.value })),
      jobTitle: payload.jobTitle,
      vacancyDescription: payload.vacancyDescription,
    };

    const result = await askCareerAssistant({
      operation: payload.mode === 'match' ? 'matchCandidateToJob' : payload.mode === 'summary' ? 'improveProfessionalSummary' : 'generateCareerAdvice',
      prompt: payload.prompt,
      context,
      jsonMode: payload.mode === 'match',
    });
    await recordAiUsage({
      profileId: profile.id,
      userId: req.user!.id,
      operation: payload.mode,
      request: { mode: payload.mode, prompt: payload.prompt, context },
      result,
    });

    res.json({
      data: {
        ok: result.ok,
        provider: result.provider,
        model: result.model,
        output: result.output,
        data: result.data,
        message: result.message,
      },
    });
  } catch (error) {
    next(error);
  }
});
