import Link from 'next/link';
import { Badge } from './Badge';
import { EMPLOYMENT_TYPE_LABELS, formatDate, isDeadlinePast } from '@/lib/format';
import type { JobListItem } from '@/lib/types';

export function JobCard({ job }: { job: JobListItem }) {
  const deadline = formatDate(job.deadlineAt);
  const deadlinePassed = isDeadlinePast(job.deadlineAt);

  return (
    <article className="rounded-xl border border-line bg-bg p-4 transition-shadow hover:shadow-md sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-ink sm:text-lg">
            <Link href={`/jobs/${job.slug}`} className="hover:text-brand">
              {job.title}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-muted">{job.employerName ?? 'Employer not specified'}</p>
        </div>
        {job.isDemo ? <Badge variant="demo">Demo listing</Badge> : null}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {job.categoryName ? <Badge variant="brand">{job.categoryName}</Badge> : null}
        <Badge variant="muted">{EMPLOYMENT_TYPE_LABELS[job.employmentType] ?? job.employmentType}</Badge>
        {job.locationText ? <Badge variant="muted">{job.locationText}</Badge> : null}
      </div>

      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
        <div className="flex gap-1">
          <dt className="font-medium">Posted:</dt>
          <dd>{formatDate(job.postedAt) ?? 'Unknown'}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="font-medium">Deadline:</dt>
          <dd className={deadlinePassed ? 'text-danger font-medium' : undefined}>
            {deadline ?? 'Not specified'}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt className="font-medium">Source:</dt>
          <dd>{job.sourceName}</dd>
        </div>
      </dl>
    </article>
  );
}
