import type { Metadata } from 'next';
import Link from 'next/link';
import { apiGet } from '@/lib/api';
import type { LocationItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Locations',
  description: 'Browse active job listings in Ethiopia by region and city.',
};

export default async function LocationsPage() {
  let locations: LocationItem[] = [];
  let failed = false;
  try {
    const res = await apiGet<{ data: LocationItem[] }>('/locations');
    locations = res.data;
  } catch {
    failed = true;
  }

  const regions = locations.filter((location) => location.parentId === null);
  const cities = locations.filter((location) => location.parentId !== null);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">Locations</h1>
      <p className="mt-2 text-sm text-muted">Opportunities across Ethiopia, by region and city.</p>
      {failed ? (
        <p className="mt-6 rounded-lg border border-line bg-surface px-4 py-6 text-sm text-muted">
          Locations are temporarily unavailable.
        </p>
      ) : (
        <>
          <h2 className="mt-8 text-lg font-bold text-ink">Regions</h2>
          <ul className="mt-4 flex flex-wrap gap-3">
            {regions.map((region) => (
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
          <h2 className="mt-10 text-lg font-bold text-ink">Cities</h2>
          <ul className="mt-4 flex flex-wrap gap-3">
            {cities.map((city) => (
              <li key={city.id}>
                <Link
                  href={`/locations/${city.slug}`}
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:border-brand hover:text-brand"
                >
                  {city.name}
                  <span className="text-xs text-muted">{city.jobCount}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
