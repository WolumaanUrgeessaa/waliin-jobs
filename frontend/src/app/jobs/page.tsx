import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterPanel, type JobsFilterValues } from '@/components/FilterPanel';
import { JobCard } from '@/components/JobCard';
import { Pagination } from '@/components/Pagination';
import { SearchBar } from '@/components/SearchBar';
import { apiGet, buildJobsQueryString, ApiError } from '@/lib/api';
import type { CategoryItem, JobSearchResult, LocationItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Browse jobs in Ethiopia',
  description:
    'Search and filter active job listings across Ethiopia by keyword, region, category, employment type and experience level.',
  alternates: { canonical: '/jobs' },
};

interface ListResponse<T> {
  data: T[];
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  const filters: JobsFilterValues = {
    q:              first(params.q)?.trim()           || undefined,
    region:         first(params.region)              || undefined,
    category:       first(params.category)            || undefined,
    employmentType: first(params.employmentType)      || undefined,
    experienceLevel:first(params.experienceLevel)     || undefined,
    postedWithin:   first(params.postedWithin)        || undefined,
    sort:           first(params.sort)                || 'newest',
  };
  const page = Math.max(1, Number.parseInt(first(params.page) ?? '1', 10) || 1);

  let jobs: JobSearchResult | null = null;
  let categories: CategoryItem[]   = [];
  let regions: LocationItem[]      = [];
  let errorMessage: string | null  = null;

  try {
    const [jobsRes, categoriesRes, locationsRes] = await Promise.all([
      // No extra filters applied here — the backend already constrains
      // to status=ACTIVE and reviewStatus=APPROVED for all sources.
      apiGet<JobSearchResult>(
        `/jobs${buildJobsQueryString({ ...filters, page, pageSize: 20 })}`,
        30,
      ),
      apiGet<ListResponse<CategoryItem>>('/categories'),
      apiGet<ListResponse<LocationItem>>('/locations'),
    ]);
    jobs       = jobsRes;
    categories = categoriesRes.data;
    regions    = locationsRes.data.filter((l) => l.parentId === null);
  } catch (error) {
    errorMessage =
      error instanceof ApiError && error.status === 400
        ? 'Some filter values were not valid. Please review your selection.'
        : 'Job listings are temporarily unavailable. Please refresh in a moment.';
  }

  const baseQuery = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value && key !== 'page') baseQuery.set(key, value);
  }

  /* True when every job on this page is a demo/seed record */
  const allDemo = jobs ? jobs.data.length > 0 && jobs.data.every((j) => j.isDemo) : false;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">Browse jobs</h1>
      <p className="mt-2 text-sm text-muted">
        Search and filter active listings. Filters are saved in the page URL so results can be shared.
      </p>

      <div className="mt-6">
        <SearchBar initialQuery={filters.q ?? ''} />
      </div>

      <div className="mt-6">
        <FilterPanel values={filters} categories={categories} regions={regions} />
      </div>

      <section className="mt-8" aria-live="polite">
        {errorMessage ? (
          <div className="rounded-xl border border-line bg-surface px-4 py-8 text-center">
            <p className="text-sm text-muted">{errorMessage}</p>
          </div>

        ) : jobs && jobs.data.length > 0 ? (
          <>
            {/* Result count + sample-data notice */}
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <p className="text-sm text-muted">
                {jobs.meta.total} job{jobs.meta.total === 1 ? '' : 's'} found
                {filters.q ? ` for "${filters.q}"` : ''}
              </p>
              {allDemo && (
                <span className="rounded-full bg-warning-light px-2.5 py-0.5 text-xs font-medium text-warning-dark">
                  Sample data — live jobs appear once sources are configured and imported
                </span>
              )}
            </div>

            <div className="grid gap-4">
              {jobs.data.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>

            <Pagination
              page={jobs.meta.page}
              totalPages={jobs.meta.totalPages}
              total={jobs.meta.total}
              baseQuery={baseQuery}
            />
          </>

        ) : (
          <div className="rounded-xl border border-line bg-surface px-4 py-12 text-center">
            <p className="font-bold text-ink">No jobs match your search.</p>
            <p className="mt-1 text-sm text-muted">
              Try removing filters or using a broader keyword.
            </p>
            <Link
              href="/jobs"
              className="mt-4 inline-block text-sm font-semibold text-brand hover:underline"
            >
              Clear all filters
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
