import { createHash } from 'node:crypto';
import { EmploymentType, ExperienceLevel } from '../generated/prisma/client.js';
import type { NormalizedListing, RawListing } from './types.js';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  'fbclid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
  'source',
  'spm',
  '_hsenc',
  '_hsmi',
  'vero_id',
]);

export function canonicalizeUrl(raw: string): string {
  const url = new URL(raw);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Unsupported URL scheme: ${url.protocol}`);
  }
  url.hash = '';
  const params = [...url.searchParams.entries()].filter(([key]) => !TRACKING_PARAMS.has(key.toLowerCase()));
  url.search = '';
  for (const [key, value] of params.sort(([a], [b]) => a.localeCompare(b))) {
    url.searchParams.append(key, value);
  }
  let href = url.toString();
  href = href.replace(/\?$/, '');
  if (url.hostname.toLowerCase().startsWith('www.')) {
    href = href.replace('//www.', '//');
  }
  return href;
}

const TAG_PATTERN = /<\/?[a-z][^>]*>/gi;

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(TAG_PATTERN, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function sanitizeText(input: string, maxLength = 50_000): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    if ((code < 32 && ch !== '\n' && ch !== '\t') || code === 127) {
      continue;
    }
    out += ch;
    if (out.length >= maxLength) {
      break;
    }
  }
  return out;
}

const EMPLOYMENT_MAP: Record<string, EmploymentType> = {
  fulltime: EmploymentType.FULL_TIME,
  'full-time': EmploymentType.FULL_TIME,
  full_time: EmploymentType.FULL_TIME,
  'full time': EmploymentType.FULL_TIME,
  ft: EmploymentType.FULL_TIME,
  parttime: EmploymentType.PART_TIME,
  'part-time': EmploymentType.PART_TIME,
  part_time: EmploymentType.PART_TIME,
  'part time': EmploymentType.PART_TIME,
  pt: EmploymentType.PART_TIME,
  contract: EmploymentType.CONTRACT,
  contractual: EmploymentType.CONTRACT,
  internship: EmploymentType.INTERNSHIP,
  temporary: EmploymentType.TEMPORARY,
  temp: EmploymentType.TEMPORARY,
  volunteer: EmploymentType.VOLUNTEER,
  volunteering: EmploymentType.VOLUNTEER,
};

export function mapEmploymentType(value: string | null | undefined): EmploymentType {
  if (!value) return EmploymentType.UNKNOWN;
  return EMPLOYMENT_MAP[value.trim().toLowerCase()] ?? EmploymentType.UNKNOWN;
}

const EXPERIENCE_MAP: Record<string, ExperienceLevel> = {
  entry: ExperienceLevel.ENTRY,
  'entry-level': ExperienceLevel.ENTRY,
  junior: ExperienceLevel.ENTRY,
  mid: ExperienceLevel.MID,
  'mid-level': ExperienceLevel.MID,
  intermediate: ExperienceLevel.MID,
  senior: ExperienceLevel.SENIOR,
  'senior-level': ExperienceLevel.SENIOR,
  executive: ExperienceLevel.EXECUTIVE,
  lead: ExperienceLevel.SENIOR,
};

export function mapExperienceLevel(value: string | null | undefined): ExperienceLevel {
  if (!value) return ExperienceLevel.NOT_SPECIFIED;
  return EXPERIENCE_MAP[value.trim().toLowerCase()] ?? ExperienceLevel.NOT_SPECIFIED;
}

export function parseDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'number') {
    const ms = value < 1e12 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const min = Date.UTC(2000, 0, 1);
  const max = Date.now() + 2 * 365 * 24 * 60 * 60 * 1000;
  if (parsed.getTime() < min || parsed.getTime() > max) return null;
  return parsed;
}

export function parseIntLoose(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value !== 'string') return null;
  const digits = value.replace(/[^\d-]/g, '');
  if (!digits) return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

export function contentHashOf(listing: {
  title: string;
  employerName: string | null;
  locationText: string | null;
  descriptionText: string | null;
}): string {
  const normalize = (v: string | null): string => (v ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  return createHash('sha256')
    .update(
      [
        normalize(listing.title),
        normalize(listing.employerName),
        normalize(listing.locationText),
        normalize(listing.descriptionText).slice(0, 4000),
      ].join('\n'),
    )
    .digest('hex');
}

function safeCanonical(input: string): string | null {
  try {
    return canonicalizeUrl(input.trim());
  } catch {
    return null;
  }
}

export function normalizeListing(raw: RawListing): NormalizedListing | null {
  const title = typeof raw.title === 'string' ? sanitizeText(htmlToText(raw.title), 300).trim() : '';
  if (!title) return null;
  const url = typeof raw.url === 'string' ? raw.url.trim() : '';
  if (!url) return null;
  const canonicalUrl = safeCanonical(url);
  if (!canonicalUrl) return null;

  const descriptionHtml = typeof raw.descriptionHtml === 'string' ? sanitizeText(raw.descriptionHtml) : null;
  const descriptionText =
    typeof raw.descriptionText === 'string' && raw.descriptionText.trim()
      ? sanitizeText(htmlToText(raw.descriptionText))
      : descriptionHtml
        ? sanitizeText(htmlToText(descriptionHtml))
        : null;

  const applyUrlRaw = typeof raw.applyUrl === 'string' && raw.applyUrl.trim() ? raw.applyUrl : null;

  return {
    sourceExternalId:
      typeof raw.externalId === 'string' && raw.externalId.trim() ? raw.externalId.trim().slice(0, 200) : null,
    canonicalUrl,
    applyUrl: applyUrlRaw ? safeCanonical(applyUrlRaw) : null,
    title: title.slice(0, 300),
    employerName:
      typeof raw.employer === 'string' && raw.employer.trim() ? sanitizeText(raw.employer.trim(), 300) : null,
    descriptionHtml,
    descriptionText,
    locationText:
      typeof raw.location === 'string' && raw.location.trim() ? sanitizeText(raw.location.trim(), 300) : null,
    region: typeof raw.region === 'string' && raw.region.trim() ? sanitizeText(raw.region.trim(), 120) : null,
    city: typeof raw.city === 'string' && raw.city.trim() ? sanitizeText(raw.city.trim(), 120) : null,
    employmentType: mapEmploymentType(typeof raw.employmentType === 'string' ? raw.employmentType : null),
    experienceLevel: mapExperienceLevel(typeof raw.experienceLevel === 'string' ? raw.experienceLevel : null),
    salaryMin: parseIntLoose(raw.salaryMin),
    salaryMax: parseIntLoose(raw.salaryMax),
    salaryCurrency:
      typeof raw.salaryCurrency === 'string' && raw.salaryCurrency.trim()
        ? raw.salaryCurrency.trim().slice(0, 10)
        : null,
    postedAt: parseDate(raw.postedAt),
    deadlineAt: parseDate(raw.deadlineAt),
    language:
      typeof raw.language === 'string' && raw.language.trim() ? raw.language.trim().slice(0, 10).toLowerCase() : 'en',
  };
}
