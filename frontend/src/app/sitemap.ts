import type { MetadataRoute } from 'next';
import { apiGet } from '@/lib/api';
import type { CategoryItem, JobSearchResult, LocationItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

interface ListResponse<T> {
  data: T[];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/jobs`, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${SITE_URL}/categories`, changeFrequency: 'daily', priority: 0.6 },
    { url: `${SITE_URL}/locations`, changeFrequency: 'daily', priority: 0.6 },
    { url: `${SITE_URL}/about`, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${SITE_URL}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE_URL}/terms`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE_URL}/contact`, changeFrequency: 'monthly', priority: 0.3 },
  ];

  try {
    const [categories, locations] = await Promise.all([
      apiGet<ListResponse<CategoryItem>>('/categories', 3600),
      apiGet<ListResponse<LocationItem>>('/locations', 3600),
    ]);

    // Paginate the public feed (already restricted to ACTIVE + APPROVED jobs,
    // so expired/removed listings never reach the sitemap). Cap at 20 pages.
    const jobEntries: MetadataRoute.Sitemap = [];
    const pageSize = 50;
    for (let page = 1; page <= 20; page += 1) {
      const jobs = await apiGet<JobSearchResult>(`/jobs?pageSize=${pageSize}&page=${page}&sort=newest`, 300);
      for (const job of jobs.data) {
        jobEntries.push({
          url: `${SITE_URL}/jobs/${job.slug}`,
          lastModified: job.lastCheckedAt,
          changeFrequency: 'daily',
          priority: 0.8,
        });
      }
      if (jobs.data.length < pageSize) break;
    }

    return [
      ...base,
      ...jobEntries,
      ...categories.data.map((category) => ({
        url: `${SITE_URL}/categories/${category.slug}`,
        changeFrequency: 'daily' as const,
        priority: 0.6,
      })),
      ...locations.data.map((location) => ({
        url: `${SITE_URL}/locations/${location.slug}`,
        changeFrequency: 'daily' as const,
        priority: 0.5,
      })),
    ];
  } catch {
    return base;
  }
}
