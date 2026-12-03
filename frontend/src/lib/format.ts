const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  timeZoneName: 'short',
});

export function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return dateFormat.format(date);
}

export function formatDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return dateTimeFormat.format(date);
}

export function isDeadlinePast(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  return date.getTime() < Date.now();
}

export function formatSalary(
  min: number | null,
  max: number | null,
  currency: string | null,
): string | null {
  if (min == null && max == null) return null;
  const fmt = (value: number) =>
    new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
  const cur = currency ? `${currency} ` : '';
  if (min != null && max != null) return `${cur}${fmt(min)} – ${fmt(max)}`;
  if (min != null) return `${cur}${fmt(min)}+`;
  return `Up to ${cur}${fmt(max as number)}`;
}

export const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  FULL_TIME: 'Full-time',
  PART_TIME: 'Part-time',
  CONTRACT: 'Contract',
  INTERNSHIP: 'Internship',
  TEMPORARY: 'Temporary',
  VOLUNTEER: 'Volunteer',
  UNKNOWN: 'Not specified',
};

export const EXPERIENCE_LEVEL_LABELS: Record<string, string> = {
  ENTRY: 'Entry level',
  MID: 'Mid level',
  SENIOR: 'Senior level',
  EXECUTIVE: 'Executive',
  NOT_SPECIFIED: 'Not specified',
};

export const EMPLOYMENT_TYPE_OPTIONS = Object.entries(EMPLOYMENT_TYPE_LABELS);
export const EXPERIENCE_LEVEL_OPTIONS = Object.entries(EXPERIENCE_LEVEL_LABELS);
export const POSTED_WITHIN_OPTIONS = [
  ['7', 'Past week'],
  ['14', 'Past 2 weeks'],
  ['30', 'Past month'],
  ['90', 'Past 3 months'],
] as const;
export const SORT_OPTIONS = [
  ['newest', 'Newest first'],
  ['deadline', 'Deadline soonest'],
  ['relevance', 'Most relevant'],
] as const;
