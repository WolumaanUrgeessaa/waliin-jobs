import { z } from 'zod';

export const employmentTypes = [
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'INTERNSHIP',
  'TEMPORARY',
  'VOLUNTEER',
  'UNKNOWN',
] as const;

export const experienceLevels = [
  'ENTRY',
  'MID',
  'SENIOR',
  'EXECUTIVE',
  'NOT_SPECIFIED',
] as const;

export const jobsQuerySchema = z.object({
  q: z.string().trim().min(1).max(200).optional(),
  region: z.string().trim().min(1).max(100).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  employmentType: z.enum(employmentTypes).optional(),
  experienceLevel: z.enum(experienceLevels).optional(),
  sourceId: z.string().uuid().optional(),
  postedWithin: z.coerce.number().int().min(1).max(365).optional(),
  deadlineBefore: z.coerce.date().optional(),
  sort: z.enum(['newest', 'deadline', 'relevance']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export type JobsQuery = z.infer<typeof jobsQuerySchema>;

export const contactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email().max(200),
  message: z.string().trim().min(10).max(5000),
});

export const slugParamSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9-]+$/, 'Invalid identifier');
