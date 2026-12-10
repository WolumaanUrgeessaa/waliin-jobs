'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { adminApi }  from '@/lib/adminApi';
import { toast }     from '@/lib/toast';
import { Button }    from '@/components/ui/Button';
import { Input }     from '@/components/ui/Input';
import { Select }    from '@/components/ui/Select';
import { FormField } from '@/components/ui/FormField';
import { Spinner }   from '@/components/ui/Spinner';

interface JobDetail {
  id: string; slug: string; title: string; employerName: string | null;
  descriptionText: string | null; locationText: string | null; region: string | null;
  city: string | null; employmentType: string; experienceLevel: string;
  salaryMin: number | null; salaryMax: number | null; salaryCurrency: string | null;
  postedAt: string | null; deadlineAt: string | null; applyUrl: string | null;
  applicationMode: 'DIRECT' | 'EXTERNAL' | 'BOTH'; applicationEmail: string | null;
  applicationInstructions: string | null; requiresCv: boolean; requiresApplicationLetter: boolean;
  canonicalUrl: string; status: string; reviewStatus: string; language: string; isDemo: boolean;
  source: { id: string; name: string };
}

export default function AdminJobDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [job,    setJob]    = useState<JobDetail | null>(null);
  const [form,   setForm]   = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);

  useEffect(() => {
    adminApi
      .get<{ data: JobDetail }>(`/api/v1/admin/jobs/${params.id}`)
      .then(({ data }) => {
        setJob(data);
        setForm({
          title:          data.title,
          employerName:   data.employerName    ?? '',
          locationText:   data.locationText    ?? '',
          region:         data.region          ?? '',
          city:           data.city            ?? '',
          employmentType: data.employmentType,
          experienceLevel:data.experienceLevel,
          salaryMin:      data.salaryMin  === null ? '' : String(data.salaryMin),
          salaryMax:      data.salaryMax  === null ? '' : String(data.salaryMax),
          salaryCurrency: data.salaryCurrency  ?? '',
          applyUrl:       data.applyUrl        ?? '',
          applicationMode: data.applicationMode,
          applicationEmail: data.applicationEmail ?? '',
          applicationInstructions: data.applicationInstructions ?? '',
          requiresCv: data.requiresCv ? 'true' : 'false',
          requiresApplicationLetter: data.requiresApplicationLetter ? 'true' : 'false',
          canonicalUrl:   data.canonicalUrl,
          language:       data.language,
        });
        setLoading(false);
      })
      .catch((err: unknown) => {
        toast.error('Failed to load job', err instanceof Error ? err.message : undefined);
        setLoading(false);
      });
  }, [params.id]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!job) return;
    setSaving(true);
    try {
      await adminApi.patch(`/api/v1/admin/jobs/${job.id}`, {
        title:          form.title,
        employerName:   form.employerName   || null,
        locationText:   form.locationText   || null,
        region:         form.region         || null,
        city:           form.city           || null,
        employmentType: form.employmentType,
        experienceLevel:form.experienceLevel,
        salaryMin:      form.salaryMin  ? Number(form.salaryMin)  : null,
        salaryMax:      form.salaryMax  ? Number(form.salaryMax)  : null,
        salaryCurrency: form.salaryCurrency || null,
        applyUrl:       form.applyUrl       || null,
        applicationMode: form.applicationMode,
        applicationEmail: form.applicationEmail || null,
        applicationInstructions: form.applicationInstructions || null,
        requiresCv: form.requiresCv === 'true',
        requiresApplicationLetter: form.requiresApplicationLetter === 'true',
        canonicalUrl:   form.canonicalUrl,
        language:       form.language,
      });
      toast.success('Job saved');
    } catch (err) {
      toast.error('Save failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  const field = (name: string, label: string, type = 'text') => (
    <FormField label={label} htmlFor={name}>
      <Input
        id={name}
        type={type}
        value={form[name] ?? ''}
        onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))}
      />
    </FormField>
  );

  if (loading) return <div className="flex items-center gap-2 text-sm text-muted"><Spinner size="sm" label="" /> Loading job…</div>;
  if (!job)    return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <button type="button" onClick={() => router.back()} className="text-sm font-semibold text-brand hover:underline">
            ← Back to jobs
          </button>
          <h1 className="font-display mt-1 text-xl font-bold text-ink">{job.title}</h1>
          <p className="text-sm text-muted">
            {job.reviewStatus} · {job.status} · {job.source.name}
            {job.isDemo ? ' · DEMO' : ''}
          </p>
        </div>
        <a
          href={job.canonicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-ink hover:bg-surface"
        >
          View source ↗
        </a>
      </div>

      <form onSubmit={(e) => void save(e)} className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">{field('title', 'Title')}</div>
        {field('employerName',   'Employer')}
        {field('locationText',   'Location text')}
        {field('region',         'Region')}
        {field('city',           'City')}

        <FormField label="Employment type" htmlFor="employmentType">
          <Select
            id="employmentType"
            value={form.employmentType ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, employmentType: e.target.value }))}
          >
            {['FULL_TIME','PART_TIME','CONTRACT','INTERNSHIP','TEMPORARY','VOLUNTEER','UNKNOWN'].map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </Select>
        </FormField>

        <FormField label="Experience level" htmlFor="experienceLevel">
          <Select
            id="experienceLevel"
            value={form.experienceLevel ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, experienceLevel: e.target.value }))}
          >
            {['ENTRY','MID','SENIOR','EXECUTIVE','NOT_SPECIFIED'].map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </Select>
        </FormField>

        {field('salaryMin',      'Salary min',       'number')}
        {field('salaryMax',      'Salary max',       'number')}
        {field('salaryCurrency', 'Currency')}
        {field('applyUrl',       'Apply URL',        'url')}
        <FormField label="Application mode" htmlFor="applicationMode">
          <Select id="applicationMode" value={form.applicationMode ?? 'EXTERNAL'} onChange={(e) => setForm((f) => ({ ...f, applicationMode: e.target.value }))}>
            {['EXTERNAL', 'DIRECT', 'BOTH'].map((v) => <option key={v} value={v}>{v}</option>)}
          </Select>
        </FormField>
        {field('applicationEmail', 'Application email', 'email')}
        <div className="sm:col-span-2">{field('applicationInstructions', 'Application instructions')}</div>
        <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={form.requiresCv === 'true'} onChange={(e) => setForm((f) => ({ ...f, requiresCv: e.target.checked ? 'true' : 'false' }))} /> Require CV</label>
        <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={form.requiresApplicationLetter === 'true'} onChange={(e) => setForm((f) => ({ ...f, requiresApplicationLetter: e.target.checked ? 'true' : 'false' }))} /> Require application letter</label>
        <div className="sm:col-span-2">{field('canonicalUrl', 'Canonical URL', 'url')}</div>
        {field('language',       'Language')}

        {job.descriptionText && (
          <div className="sm:col-span-2">
            <p className="mb-1 text-xs font-medium text-muted">Description (read-only)</p>
            <p className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-surface p-3 text-sm text-muted">
              {job.descriptionText}
            </p>
          </div>
        )}

        <div className="sm:col-span-2">
          <Button type="submit" loading={saving}>Save changes</Button>
        </div>
      </form>
    </div>
  );
}
