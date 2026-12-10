'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { recordJobSearch } from '@/lib/recordJobSearch';
import {
  EMPLOYMENT_TYPE_OPTIONS,
  EXPERIENCE_LEVEL_OPTIONS,
  POSTED_WITHIN_OPTIONS,
  SORT_OPTIONS,
} from '@/lib/format';
import type { CategoryItem, LocationItem } from '@/lib/types';

export interface JobsFilterValues {
  q?: string;
  region?: string;
  category?: string;
  employmentType?: string;
  experienceLevel?: string;
  postedWithin?: string;
  sort?: string;
}

function SelectField({
  id,
  name,
  label,
  value,
  options,
}: {
  id: string;
  name: string;
  label: string;
  value: string | undefined;
  options: ReadonlyArray<readonly [string, string]>;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={value ?? ''}
        className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink"
      >
        <option value="">Any</option>
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </div>
  );
}

export function FilterPanel({
  values,
  categories,
  regions,
}: {
  values: JobsFilterValues;
  categories: CategoryItem[];
  regions: LocationItem[];
}) {
  const router = useRouter();
  const hasFilters = Boolean(
    values.region ||
      values.category ||
      values.employmentType ||
      values.experienceLevel ||
      values.postedWithin,
  );

  return (
    <form
      action="/jobs"
      method="get"
      onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; void recordJobSearch(form).then((destination) => router.push(destination)); }}
      className="rounded-xl border border-line bg-surface p-4"
      aria-label="Job filters"
    >
      {values.q ? <input type="hidden" name="q" value={values.q} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SelectField
          id="filter-region"
          name="region"
          label="Region"
          value={values.region}
          options={regions.map((region) => [region.name, region.name])}
        />
        <SelectField
          id="filter-category"
          name="category"
          label="Category"
          value={values.category}
          options={categories.map((category) => [category.slug, category.name])}
        />
        <SelectField
          id="filter-employment"
          name="employmentType"
          label="Employment type"
          value={values.employmentType}
          options={[...EMPLOYMENT_TYPE_OPTIONS]}
        />
        <SelectField
          id="filter-experience"
          name="experienceLevel"
          label="Experience level"
          value={values.experienceLevel}
          options={[...EXPERIENCE_LEVEL_OPTIONS]}
        />
        <SelectField
          id="filter-posted"
          name="postedWithin"
          label="Date posted"
          value={values.postedWithin}
          options={[...POSTED_WITHIN_OPTIONS]}
        />
        <SelectField
          id="filter-sort"
          name="sort"
          label="Sort by"
          value={values.sort ?? 'newest'}
          options={[...SORT_OPTIONS]}
        />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <button
          type="submit"
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          Apply filters
        </button>
        {hasFilters ? (
          <Link href="/jobs" className="text-sm font-medium text-brand hover:underline">
            Clear filters
          </Link>
        ) : null}
      </div>
    </form>
  );
}
