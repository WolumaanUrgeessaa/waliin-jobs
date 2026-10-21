import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { JobCard } from '@/components/JobCard';
import { ApiError, apiGet } from '@/lib/api';
import type { CategoryItem, JobSearchResult } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function getCategory(slug: string): Promise<CategoryItem | null> {
  try {
    const res = await apiGet<{ data: CategoryItem }>(`/categories/${encodeURIComponent(slug)}`);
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
  const category = await getCategory(slug);
  if (!category) return { title: 'Category not found' };
  return {
    title: `${category.name} jobs`,
    description: `Browse active ${category.name} job listings in Ethiopia on Waliin Jobs.`,
    alternates: { canonical: `/categories/${category.slug}` },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();

  let jobs: JobSearchResult | null = null;
  try {
    jobs = await apiGet<JobSearchResult>(`/jobs?category=${encodeURIComponent(slug)}&pageSize=50`);
  } catch {
    jobs = null;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <nav className="text-sm" aria-label="Breadcrumb">
        <Link href="/categories" className="font-medium text-brand hover:underline">
          ← All categories
        </Link>
      </nav>
      <h1 className="mt-3 text-2xl font-bold text-ink sm:text-3xl">{category.name} jobs</h1>
      <p className="mt-2 text-sm text-muted">
        {jobs?.meta.total ?? category.jobCount} active listing
        {(jobs?.meta.total ?? category.jobCount) === 1 ? '' : 's'} in this category.
      </p>

      {jobs && jobs.data.length > 0 ? (
        <div className="mt-8 grid gap-4">
          {jobs.data.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      ) : (
        <p className="mt-8 rounded-lg border border-line bg-surface px-4 py-8 text-sm text-muted">
          No active jobs in this category right now.
        </p>
      )}
    </div>
  );
}
