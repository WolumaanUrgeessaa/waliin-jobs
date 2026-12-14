import Link from 'next/link';
import type { Metadata } from 'next';import { JobCard } from '@/components/JobCard';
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
      <section className="bg-gradient-to-b from-brand-light to-bg">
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
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {latestChecked ? (
              <p className="text-xs text-muted">
                Source data last refreshed {formatDateTime(latestChecked)} (UTC).
              </p>
            ) : null}
            <Link href="/career/register" className="text-sm font-semibold text-brand hover:underline">
              Build your career profile →
            </Link>
          </div>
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
                    className="flex items-center justify-between rounded-lg border border-line bg-bg px-4 py-3 text-sm font-medium text-ink hover:border-brand hover:text-brand"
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
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-bg px-4 py-2 text-sm font-medium text-ink hover:border-brand hover:text-brand"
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
          <div className="flex flex-col gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-light text-brand">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4"/><path d="M21 12c0 4.97-4.03 9-9 9S3 16.97 3 12 7.03 3 12 3s9 4.03 9 9z"/></svg>
            </div>
            <h3 className="font-display font-semibold text-ink">Permitted sources only</h3>
            <p className="text-sm text-muted">
              We collect listings only from sources whose terms and access rules have been
              reviewed — never through paywalls, logins, or blocked access.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-light text-brand">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>
            </div>
            <h3 className="font-display font-semibold text-ink">Clear attribution</h3>
            <p className="text-sm text-muted">
              Every listing shows its source, original link, and freshness so you can judge what
              you are reading.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-light text-accent">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            </div>
            <h3 className="font-display font-semibold text-ink">Apply at the original</h3>
            <p className="text-sm text-muted">
              Waliin Jobs never accepts applications. One click takes you to the employer or
              publisher to apply.
            </p>
          </div>
        </div>
      </section>

      {/* Employer + career hub CTAs */}
      <section className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-bg p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-brand">For employers</p>
            <h2 className="mt-2 text-xl font-bold text-ink">Reach candidates directly</h2>
            <p className="mt-2 text-sm text-muted">
              Post vacancies, manage your applicant pipeline, schedule interviews, and track outcomes — all in one place.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/employer/login"
                className="inline-flex rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
              >
                Sign in to employer portal
              </Link>
              <Link
                href="/candidates"
                className="inline-flex rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                Browse opt-in talent →
              </Link>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-bg p-6">
            <p className="text-xs font-bold uppercase tracking-wide text-brand">For job seekers</p>
            <h2 className="mt-2 text-xl font-bold text-ink">Build your career profile</h2>
            <p className="mt-2 text-sm text-muted">
              Track your applications, generate tailored CVs, practice interviews, and get AI-powered job matching — free for every candidate.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/career/register"
                className="inline-flex rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
              >
                Create career profile
              </Link>
              <Link
                href="/impact"
                className="inline-flex rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                See our impact →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
