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
    const [jobs, categories, locations] = await Promise.all([
      apiGet<JobSearchResult>('/jobs?pageSize=50&sort=newest', 300),
      apiGet<ListResponse<CategoryItem>>('/categories', 3600),
      apiGet<ListResponse<LocationItem>>('/locations', 3600),
    ]);

    return [
      ...base,
      ...jobs.data.map((job) => ({
        url: `${SITE_URL}/jobs/${job.slug}`,
        lastModified: job.lastCheckedAt,
        changeFrequency: 'daily' as const,
        priority: 0.8,
      })),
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
