import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { JobCard } from '@/components/JobCard';
import { ApiError, apiGet } from '@/lib/api';
import type { JobSearchResult, LocationItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function getLocation(slug: string): Promise<LocationItem | null> {
  try {
    const res = await apiGet<{ data: LocationItem }>(`/locations/${encodeURIComponent(slug)}`);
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
  const location = await getLocation(slug);
  if (!location) return { title: 'Location not found' };
  return {
    title: `Jobs in ${location.name}`,
    description: `Browse active job listings in ${location.name} on Waliin Jobs.`,
    alternates: { canonical: `/locations/${location.slug}` },
  };
}

export default async function LocationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const location = await getLocation(slug);
  if (!location) notFound();

  const isRegion = location.parentId === null;
  const filterParam = isRegion
    ? `region=${encodeURIComponent(location.name)}`
    : `city=${encodeURIComponent(location.name)}`;

  let jobs: JobSearchResult | null = null;
  try {
    jobs = await apiGet<JobSearchResult>(`/jobs?${filterParam}&pageSize=50`);
  } catch {
    jobs = null;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <nav className="text-sm" aria-label="Breadcrumb">
        <Link href="/locations" className="font-medium text-brand hover:underline">
          ← All locations
        </Link>
      </nav>
      <h1 className="mt-3 text-2xl font-bold text-ink sm:text-3xl">
        Jobs in {location.name}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {isRegion ? 'Region' : `City in ${location.region}`} · {jobs?.meta.total ?? location.jobCount}{' '}
        active listing{(jobs?.meta.total ?? location.jobCount) === 1 ? '' : 's'}
      </p>

      {jobs && jobs.data.length > 0 ? (
        <div className="mt-8 grid gap-4">
          {jobs.data.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      ) : (
        <p className="mt-8 rounded-lg border border-line bg-surface px-4 py-8 text-sm text-muted">
          No active jobs found for this location right now.
        </p>
      )}
    </div>
  );
}
