'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { candidateApi, CandidateApiError } from '@/lib/candidateApi';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { Textarea } from '@/components/ui/Textarea';
import { toast } from '@/lib/toast';

type Method = 'EMPLOYER_WEBSITE' | 'EMAIL' | 'OTHER';
type Job = {
  id: string;
  title: string;
  employerName: string | null;
  applicationMode: 'DIRECT' | 'EXTERNAL' | 'BOTH';
  applyUrl: string | null;
  applicationEmail: string | null;
  applicationInstructions: string | null;
  deadlineAt: string | null;
};

function localDateValue() {
  const today = new Date();
  const offset = today.getTimezoneOffset();
  return new Date(today.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function safeHttpUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export default function RecordExternalApplicationPage() {
  const params = useParams<{ jobId: string }>();
  const jobId = params.jobId;
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [method, setMethod] = useState<Method>('EMPLOYER_WEBSITE');
  const [submittedAt, setSubmittedAt] = useState('');
  const [coverMessage, setCoverMessage] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadJob = useCallback(async () => {
    try {
      const response = await candidateApi.get<{ data: Job }>(`/jobs/${jobId}`);
      setJob(response.data);
      if (!response.data.applyUrl && response.data.applicationEmail) setMethod('EMAIL');
    } catch (error) {
      if (error instanceof CandidateApiError && error.status === 401) {
        router.replace(`/career/login?next=/career/applications/record/${jobId}`);
        return;
      }
      toast.error('Vacancy could not be loaded', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [jobId, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSubmittedAt(localDateValue());
      void loadJob();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadJob]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!job || !confirmed) return;
    setSubmitting(true);
    try {
      const response = await candidateApi.post<{ data: { referenceNumber: string } }>('/applications/external', {
        jobId: job.id,
        method,
        submittedAt: new Date(`${submittedAt}T12:00:00.000Z`).toISOString(),
        confirmed: true,
        coverMessage: coverMessage.trim() || undefined,
      });
      toast.success('External application recorded', `Tracking reference: ${response.data.referenceNumber}`);
      router.replace('/career/applications');
    } catch (error) {
      toast.error('External application could not be recorded', error instanceof Error ? error.message : undefined);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" label="Loading vacancy…" /></div>;
  if (!job) return <main className="mx-auto max-w-2xl px-4 py-10"><p className="text-sm text-muted">The vacancy could not be loaded.</p><Link href="/jobs" className="mt-4 inline-block text-sm font-semibold text-brand hover:underline">Browse vacancies</Link></main>;
  if (job.applicationMode === 'DIRECT') return <main className="mx-auto max-w-2xl px-4 py-10"><h1 className="text-2xl font-bold text-ink">External tracking unavailable</h1><p className="mt-2 text-sm text-muted">This vacancy accepts applications through Waliin Jobs only.</p><Link href={`/career/apply/${job.id}`} className="mt-5 inline-block text-sm font-semibold text-brand hover:underline">Continue to direct application</Link></main>;

  const safeUrl = safeHttpUrl(job.applyUrl);

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <Link href={`/jobs/${job.id}`} className="text-sm font-semibold text-brand hover:underline">← Back to vacancy</Link>
      <h1 className="mt-4 text-2xl font-bold text-ink">Record an external application</h1>
      <p className="mt-1 text-sm text-muted">{job.title}{job.employerName ? ` · ${job.employerName}` : ''}</p>
      <p className="mt-4 rounded-lg border border-line bg-surface p-4 text-sm text-muted">Only record this after you have actually submitted your application to the employer. Opening an external destination does not create a tracking record.</p>
      {job.applicationInstructions ? <p className="mt-3 text-sm text-muted">{job.applicationInstructions}</p> : null}
      <div className="mt-4 flex flex-wrap gap-3 text-sm">
        {safeUrl ? <a href={safeUrl} target="_blank" rel="noopener noreferrer external" className="font-semibold text-brand hover:underline">Open employer application destination ↗</a> : null}
        {job.applicationEmail ? <a href={`mailto:${job.applicationEmail}`} className="font-semibold text-brand hover:underline">Email {job.applicationEmail}</a> : null}
      </div>
      <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-5 rounded-2xl border border-line bg-bg p-6 shadow-sm">
        <div>
          <label htmlFor="external-method" className="text-sm font-semibold text-ink">How did you submit?</label>
          <select id="external-method" value={method} onChange={(event) => setMethod(event.target.value as Method)} className="mt-2 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">
            {safeUrl ? <option value="EMPLOYER_WEBSITE">Employer website</option> : null}
            {job.applicationEmail ? <option value="EMAIL">Email</option> : null}
            <option value="OTHER">Other method</option>
          </select>
        </div>
        <div>
          <label htmlFor="external-date" className="text-sm font-semibold text-ink">Date submitted</label>
          <input id="external-date" type="date" required max={localDateValue()} value={submittedAt} onChange={(event) => setSubmittedAt(event.target.value)} className="mt-2 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" />
        </div>
        <div>
          <label htmlFor="external-message" className="text-sm font-semibold text-ink">Optional note</label>
          <Textarea id="external-message" rows={4} maxLength={4000} value={coverMessage} onChange={(event) => setCoverMessage(event.target.value)} className="mt-2" />
        </div>
        <label className="flex items-start gap-2 text-sm text-muted"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1" required /><span>I confirm that I submitted my application to the employer on the date and by the method selected above. This record is for my tracking; it does not verify that the employer received or reviewed it.</span></label>
        <Button type="submit" loading={submitting} disabled={!confirmed || !submittedAt}>Record submitted application</Button>
      </form>
    </main>
  );
}
