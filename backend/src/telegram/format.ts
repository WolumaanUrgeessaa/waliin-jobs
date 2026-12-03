export interface JobMessageInput {
  title: string;
  employerName?: string | null;
  locationText?: string | null;
  employmentType?: string | null;
  descriptionText?: string | null;
  deadlineAt?: Date | null;
  applyUrl?: string | null;
  slug: string;
  language?: string;
  sourceName?: string | null;
}

const TELEGRAM_MESSAGE_LIMIT = 4096;
const SUMMARY_MAX_CHARS = 220;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

const EMPLOYMENT_LABELS: Record<string, string> = {
  FULL_TIME: 'Full-time',
  PART_TIME: 'Part-time',
  CONTRACT: 'Contract',
  INTERNSHIP: 'Internship',
  TEMPORARY: 'Temporary',
  VOLUNTEER: 'Volunteer',
};

export function formatJobMessage(job: JobMessageInput, webBaseUrl: string): string {
  const lines: string[] = [];
  lines.push(`<b>${escapeHtml(truncateText(job.title, 200))}</b>`);

  if (job.employerName) {
    lines.push(`<b>Employer:</b> ${escapeHtml(job.employerName)}`);
  }
  if (job.locationText) {
    lines.push(`<b>Location:</b> ${escapeHtml(job.locationText)}`);
  }
  const employment = job.employmentType ? EMPLOYMENT_LABELS[job.employmentType] : undefined;
  if (employment) {
    lines.push(`<b>Type:</b> ${employment}`);
  }
  if (job.descriptionText) {
    const summary = truncateText(job.descriptionText.replace(/\s+/g, ' ').trim(), SUMMARY_MAX_CHARS);
    if (summary) {
      lines.push(escapeHtml(summary));
    }
  }
  if (job.deadlineAt) {
    const iso = job.deadlineAt.toISOString().slice(0, 10);
    lines.push(`<b>Deadline:</b> ${iso}`);
  }
  if (job.sourceName) {
    lines.push(`<i>Source: ${escapeHtml(job.sourceName)}</i>`);
  }

  const links: string[] = [];
  if (job.applyUrl) {
    links.push(`<a href="${escapeHtml(job.applyUrl)}">Apply now</a>`);
  }
  const detailUrl = `${webBaseUrl.replace(/\/+$/, '')}/jobs/${job.slug}`;
  links.push(`<a href="${escapeHtml(detailUrl)}">View details</a>`);
  lines.push(links.join(' · '));

  let message = lines.join('\n');
  if (message.length > TELEGRAM_MESSAGE_LIMIT) {
    message = `${message.slice(0, TELEGRAM_MESSAGE_LIMIT - 1)}…`;
  }
  return message;
}

export function formatPreview(job: JobMessageInput, webBaseUrl: string): string {
  return formatJobMessage(job, webBaseUrl);
}
