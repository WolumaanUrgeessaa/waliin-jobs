'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { adminApi } from '@/lib/adminApi';

interface JobDetail {
  id: string;
  slug: string;
  title: string;
  employerName: string | null;
  descriptionText: string | null;
  locationText: string | null;
  region: string | null;
  city: string | null;
  employmentType: string;
  experienceLevel: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  postedAt: string | null;
  deadlineAt: string | null;
  applyUrl: string | null;
  canonicalUrl: string;
  status: string;
  reviewStatus: string;
  language: string;
  isDemo: boolean;
  source: { id: string; name: string };
}

export default function AdminJobDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi
      .get<{ data: JobDetail }>(`/api/v1/admin/jobs/${params.id}`)
      .then(({ data }) => {
        setJob(data);
        setForm({
          title: data.title,
          employerName: data.employerName ?? '',
          locationText: data.locationText ?? '',
          region: data.region ?? '',
          city: data.city ?? '',
          employmentType: data.employmentType,
          experienceLevel: data.experienceLevel,
          salaryMin: data.salaryMin === null ? '' : String(data.salaryMin),
          salaryMax: data.salaryMax === null ? '' : String(data.salaryMax),
          salaryCurrency: data.salaryCurrency ?? '',
          applyUrl: data.applyUrl ?? '',
          canonicalUrl: data.canonicalUrl,
          language: data.language,
        });
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, [params.id]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!job) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await adminApi.patch(`/api/v1/admin/jobs/${job.id}`, {
        title: form.title,
        employerName: form.employerName || null,
        locationText: form.locationText || null,
        region: form.region || null,
        city: form.city || null,
        employmentType: form.employmentType,
        experienceLevel: form.experienceLevel,
        salaryMin: form.salaryMin ? Number(form.salaryMin) : null,
        salaryMax: form.salaryMax ? Number(form.salaryMax) : null,
        salaryCurrency: form.salaryCurrency || null,
        applyUrl: form.applyUrl || null,
        canonicalUrl: form.canonicalUrl,
        language: form.language,
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  if (!job && !error) return <p className="text-sm text-muted">Loading job…</p>;
  if (!job) return <p className="text-sm text-red-700">{error}</p>;

  const field = (name: string, label: string, type = 'text') => (
    <div>
      <label htmlFor={name} className="block text-xs font-medium text-muted">
        {label}
      </label>
      <input
        id={name}
        type={type}
        value={form[name] ?? ''}
        onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))}
        className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
      />
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <button type="button" onClick={() => router.back()} className="text-sm font-semibold text-brand hover:underline">
            ← Back to jobs
          </button>
          <h1 className="mt-1 text-xl font-bold text-slate-900">{job.title}</h1>
          <p className="text-sm text-muted">
            {job.reviewStatus} · {job.status} · source: {job.source.name}
            {job.isDemo ? ' · DEMO LISTING' : ''}
          </p>
        </div>
        <a
          href={job.canonicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          View source
        </a>
      </div>

      <form onSubmit={(e) => void save(e)} className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">{field('title', 'Title')}</div>
        {field('employerName', 'Employer')}
        {field('locationText', 'Location text')}
        {field('region', 'Region')}
        {field('city', 'City')}
        <div>
          <label htmlFor="employmentType" className="block text-xs font-medium text-muted">
            Employment type
          </label>
          <select
            id="employmentType"
            value={form.employmentType ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, employmentType: e.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          >
            {['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'TEMPORARY', 'VOLUNTEER', 'UNKNOWN'].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="experienceLevel" className="block text-xs font-medium text-muted">
            Experience level
          </label>
          <select
            id="experienceLevel"
            value={form.experienceLevel ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, experienceLevel: e.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          >
            {['ENTRY', 'MID', 'SENIOR', 'EXECUTIVE', 'NOT_SPECIFIED'].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {field('salaryMin', 'Salary min', 'number')}
        {field('salaryMax', 'Salary max', 'number')}
        {field('salaryCurrency', 'Currency')}
        {field('applyUrl', 'Apply URL', 'url')}
        <div className="sm:col-span-2">{field('canonicalUrl', 'Canonical URL', 'url')}</div>
        {field('language', 'Language')}
        {job.descriptionText ? (
          <div className="sm:col-span-2">
            <p className="text-xs font-medium text-muted">Description (read-only)</p>
            <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm text-slate-700">
              {job.descriptionText}
            </p>
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="sm:col-span-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p className="sm:col-span-2 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">Saved.</p>
        ) : null}
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
