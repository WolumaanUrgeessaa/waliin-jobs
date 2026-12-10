import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApplyButton } from '@/components/ApplyButton';
import { CareerJobActions } from '@/components/CareerJobActions';
import { Badge } from '@/components/Badge';
import { ApiError, apiGet } from '@/lib/api';
import {
  EMPLOYMENT_TYPE_LABELS,
  EXPERIENCE_LEVEL_LABELS,
  formatDateTime,
  formatDate,
  formatSalary,
} from '@/lib/format';
import type { PublicJobDetail } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface JobPostingJsonLd {
  '@context': 'https://schema.org';
  '@type': 'JobPosting';
  title: string;
  description: string;
  datePosted?: string;
  validThrough?: string;
  employmentType?: string;
  hiringOrganization?: { name: string };
  jobLocation?: Array<{
    '@type': 'JobLocation';
    address: { '@type': 'PostalAddress'; addressLocality?: string; addressRegion?: string; addressCountry?: string };
  }>;
  directApply?: boolean;
}

function buildJsonLd(job: PublicJobDetail): JobPostingJsonLd | null {
  if (!job.title || !job.descriptionText) return null;

  const posting: JobPostingJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: job.descriptionText,
    directApply: false,
  };

  if (job.postedAt) posting.datePosted = job.postedAt;
  if (job.deadlineAt) posting.validThrough = job.deadlineAt;
  if (job.employerName) posting.hiringOrganization = { name: job.employerName };

  const typeSchema =
    job.employmentType === 'FULL_TIME'
      ? 'FULL_TIME'
      : job.employmentType === 'PART_TIME'
        ? 'PART_TIME'
        : job.employmentType === 'CONTRACT'
          ? 'CONTRACT'
          : job.employmentType === 'INTERNSHIP'
            ? 'INTERNSHIP'
            : job.employmentType === 'VOLUNTEER'
              ? 'VOLUNTEER'
              : null;
  if (typeSchema) posting.employmentType = typeSchema;

  if (job.locationText) {
    posting.jobLocation = [
      {
        '@type': 'JobLocation',
        address: {
          '@type': 'PostalAddress',
          addressLocality: job.city ?? undefined,
          addressRegion: job.region ?? undefined,
          addressCountry: 'ET',
        },
      },
    ];
  }

  return posting;
}

async function getJob(slug: string): Promise<PublicJobDetail | null> {
  try {
    const res = await apiGet<{ data: PublicJobDetail }>(`/jobs/${encodeURIComponent(slug)}`, 60);
    return res.data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const job = await getJob(slug);
  if (!job) return { title: 'Job not found' };

  const description =
    job.descriptionText?.slice(0, 155).trim() ??
    `${job.title}${job.employerName ? ` at ${job.employerName}` : ''} — listed on Waliin Jobs.`;

  return {
    title: `${job.title}${job.employerName ? ` at ${job.employerName}` : ''}`,
    description,
    alternates: { canonical: `/jobs/${job.slug}` },
    openGraph: {
      title: job.title,
      description,
      type: 'article',
    },
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const job = await getJob(slug);
  if (!job) notFound();

  const jsonLd = buildJsonLd(job);
  const salary = formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      ) : null}

      <nav className="text-sm" aria-label="Breadcrumb">
        <Link href="/jobs" className="font-medium text-brand hover:underline">
          ← All jobs
        </Link>
      </nav>

      <article className="mt-4 rounded-xl border border-line bg-bg p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-ink sm:text-3xl">{job.title}</h1>
            <p className="mt-2 text-lg text-muted">{job.employerName ?? 'Employer not specified'}</p>
          </div>
          {job.isDemo ? <Badge variant="demo">Demo listing</Badge> : null}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {job.categoryName ? (
            <Link href={`/categories/${job.categorySlug ?? ''}`}>
              <Badge variant="brand">{job.categoryName}</Badge>
            </Link>
          ) : null}
          <Badge variant="muted">
            {EMPLOYMENT_TYPE_LABELS[job.employmentType] ?? job.employmentType}
          </Badge>
          <Badge variant="muted">
            {EXPERIENCE_LEVEL_LABELS[job.experienceLevel] ?? job.experienceLevel}
          </Badge>
          {job.locationText ? <Badge variant="muted">{job.locationText}</Badge> : null}
        </div>

        <dl className="mt-6 grid gap-4 border-t border-line pt-6 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-ink">Posted</dt>
            <dd className="mt-1 text-muted">{formatDate(job.postedAt) ?? 'Not disclosed'}</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">Application deadline</dt>
            <dd className="mt-1 text-muted">{formatDate(job.deadlineAt) ?? 'Not specified'}</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">Salary</dt>
            <dd className="mt-1 text-muted">{salary ?? 'Not specified by source'}</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">Last checked</dt>
            <dd className="mt-1 text-muted">{formatDateTime(job.lastCheckedAt)}</dd>
          </div>
        </dl>

        {job.descriptionText ? (
          <section className="mt-8 border-t border-line pt-6">
            <h2 className="text-lg font-bold text-ink">Job description</h2>
            <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted">
              {job.descriptionText}
            </div>
          </section>
        ) : null}

        <section className="mt-8 rounded-lg bg-surface p-4 text-sm">
          <h2 className="font-semibold text-ink">Source & attribution</h2>
          <p className="mt-2 text-muted">
            Listed by <span className="font-medium text-ink">{job.sourceName}</span>
            {job.sourceAttribution ? ` — ${job.sourceAttribution}` : ''}.
          </p>
          {job.sourceBaseUrl ? (
            <p className="mt-1 text-xs text-muted">
              Original listing: {' '}
              <a
                href={job.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer external"
                className="font-medium text-brand hover:underline"
              >
                {job.canonicalUrl}
              </a>
            </p>
          ) : null}
          <p className="mt-1 text-xs text-muted">
            Waliin Jobs aggregates listings; it is not the employer and has not verified the
            vacancy with the employer.
          </p>
        </section>

        <div className="mt-8">
          <ApplyButton
            jobId={job.id}
            applyUrl={job.applyUrl}
            applicationEmail={job.applicationEmail}
            applicationMode={job.applicationMode}
            employerName={job.employerName}
          />
        </div>
        <CareerJobActions jobId={job.id} />
      </article>
    </div>
  );
}
