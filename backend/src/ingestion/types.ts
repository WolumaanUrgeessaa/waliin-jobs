import type { EmploymentType, ExperienceLevel, SourceType } from '../generated/prisma/client.js';

export interface RawListing {
  externalId?: string | null;
  url?: string | null;
  applyUrl?: string | null;
  title?: string | null;
  employer?: string | null;
  descriptionHtml?: string | null;
  descriptionText?: string | null;
  location?: string | null;
  region?: string | null;
  city?: string | null;
  employmentType?: string | null;
  experienceLevel?: string | null;
  salaryMin?: number | string | null;
  salaryMax?: number | string | null;
  salaryCurrency?: string | null;
  postedAt?: string | number | Date | null;
  deadlineAt?: string | number | Date | null;
  language?: string | null;
  [key: string]: unknown;
}

export interface NormalizedListing {
  sourceExternalId: string | null;
  canonicalUrl: string;
  applyUrl: string | null;
  title: string;
  employerName: string | null;
  descriptionHtml: string | null;
  descriptionText: string | null;
  locationText: string | null;
  region: string | null;
  city: string | null;
  employmentType: EmploymentType;
  experienceLevel: ExperienceLevel;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  postedAt: Date | null;
  deadlineAt: Date | null;
  language: string;
}

export interface AdapterTestResult {
  ok: boolean;
  message: string;
  details?: Record<string, unknown>;
}

export interface SafeHttpClient {
  get(url: string, options?: { headers?: Record<string, string> }): Promise<{ statusCode: number; body: string; finalUrl: string }>;
}

export interface SourceAdapter {
  sourceType: SourceType;
  validateConfig(config: unknown): unknown;
  testConnection(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<AdapterTestResult>;
  fetchListings(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<RawListing[]>;
  normalize(raw: RawListing, context: { sourceId: string }): NormalizedListing | null;
}
