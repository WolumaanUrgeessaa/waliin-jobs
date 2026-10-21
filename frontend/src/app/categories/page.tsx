import type { Metadata } from 'next';
import Link from 'next/link';
import { apiGet } from '@/lib/api';
import type { CategoryItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Job categories',
  description: 'Browse active job listings in Ethiopia by category.',
};

export default async function CategoriesPage() {
  let categories: CategoryItem[] = [];
  let failed = false;
  try {
    const res = await apiGet<{ data: CategoryItem[] }>('/categories');
    categories = res.data;
  } catch {
    failed = true;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">Job categories</h1>
      <p className="mt-2 text-sm text-muted">Explore opportunities by professional field.</p>
      {failed ? (
        <p className="mt-6 rounded-lg border border-line bg-surface px-4 py-6 text-sm text-muted">
          Categories are temporarily unavailable.
        </p>
      ) : (
        <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <li key={category.id}>
              <Link
                href={`/categories/${category.slug}`}
                className="flex items-center justify-between rounded-lg border border-line bg-white px-4 py-3 text-sm font-medium text-ink hover:border-brand hover:text-brand"
              >
                <span>{category.name}</span>
                <span className="text-xs text-muted">{category.jobCount} jobs</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
