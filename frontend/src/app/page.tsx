import Link from 'next/link';
import type { Metadata } from 'next';
import { JobCard } from '@/components/JobCard';
import { SearchBar } from '@/components/SearchBar';
import { apiGet } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { CategoryItem, JobSearchResult, LocationItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

interface ListResponse<T> {
  data: T[];
}

async function getHomeData() {
  const [jobs, categories, locations] = await Promise.all([
    apiGet<JobSearchResult>('/jobs?pageSize=6&sort=newest'),
    apiGet<ListResponse<CategoryItem>>('/categories'),
    apiGet<ListResponse<LocationItem>>('/locations'),
  ]);
  return { jobs, categories: categories.data, locations: locations.data };
}

export default async function HomePage() {
  let data: Awaited<ReturnType<typeof getHomeData>> | null = null;
  let loadFailed = false;

  try {
    data = await getHomeData();
  } catch {
    loadFailed = true;
  }

  const topCategories = (data?.categories ?? []).filter((c) => c.jobCount > 0).slice(0, 12);
  const topRegions = (data?.locations ?? [])
    .filter((location) => location.parentId === null && location.jobCount > 0)
    .slice(0, 8);
  const latestChecked = data?.jobs.data[0]?.lastCheckedAt;

  return (
    <div>
      <section className="bg-gradient-to-b from-brand-light to-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
          <p className="text-sm font-semibold uppercase tracking-wide text-brand">
            Ethiopia job discovery
          </p>
          <h1 className="mt-2 max-w-2xl text-3xl font-bold leading-tight text-ink sm:text-5xl">
            Find the right opportunity, then apply at the source.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-muted sm:text-lg">
            Waliin Jobs brings permitted listings from across Ethiopia into one searchable
            directory — with clear source attribution and links to the original application page.
          </p>
          <div className="mt-8 max-w-2xl">
            <SearchBar />
          </div>
          {latestChecked ? (
            <p className="mt-4 text-xs text-muted">
              Source data last refreshed {formatDateTime(latestChecked)} (UTC).
            </p>
          ) : null}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-ink sm:text-2xl">Latest jobs</h2>
          <Link href="/jobs" className="text-sm font-semibold text-brand hover:underline">
            View all jobs →
          </Link>
        </div>
        {loadFailed ? (
          <p className="mt-6 rounded-lg border border-line bg-surface px-4 py-6 text-sm text-muted">
            Job data is temporarily unavailable. Please refresh in a moment.
          </p>
        ) : data && data.jobs.data.length > 0 ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.jobs.data.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        ) : (
          <p className="mt-6 rounded-lg border border-line bg-surface px-4 py-6 text-sm text-muted">
            No active jobs are published right now. Check back soon.
          </p>
        )}
      </section>

      {topCategories.length > 0 ? (
        <section className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <h2 className="text-xl font-bold text-ink sm:text-2xl">Browse by category</h2>
            <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {topCategories.map((category) => (
                <li key={category.id}>
                  <Link
                    href={`/categories/${category.slug}`}
                    className="flex items-center justify-between rounded-lg border border-line bg-white px-4 py-3 text-sm font-medium text-ink hover:border-brand hover:text-brand"
                  >
                    <span>{category.name}</span>
                    <span className="text-xs text-muted">{category.jobCount}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {topRegions.length > 0 ? (
        <section className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-xl font-bold text-ink sm:text-2xl">Popular locations</h2>
          <ul className="mt-6 flex flex-wrap gap-3">
            {topRegions.map((region) => (
              <li key={region.id}>
                <Link
                  href={`/locations/${region.slug}`}
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:border-brand hover:text-brand"
                >
                  {region.name}
                  <span className="text-xs text-muted">{region.jobCount}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-3">
          <div>
            <h3 className="font-semibold text-ink">Permitted sources only</h3>
            <p className="mt-2 text-sm text-muted">
              We collect listings only from sources whose terms and access rules have been
              reviewed — never through paywalls, logins, or blocked access.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-ink">Clear attribution</h3>
            <p className="mt-2 text-sm text-muted">
              Every listing shows its source, original link, and freshness so you can judge what
              you are reading.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-ink">Apply at the original</h3>
            <p className="mt-2 text-sm text-muted">
              Waliin Jobs never accepts applications. One click takes you to the employer or
              publisher to apply.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
