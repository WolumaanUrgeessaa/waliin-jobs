'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { candidateApi, CandidateApiError } from '@/lib/candidateApi';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { Textarea } from '@/components/ui/Textarea';
import { toast } from '@/lib/toast';

type Document = { id: string; name?: string; title?: string; status: string; updatedAt: string };
type Job = { id: string; title: string; employerName: string | null; applicationMode: 'DIRECT' | 'EXTERNAL' | 'BOTH'; requiresCv: boolean; requiresApplicationLetter: boolean; deadlineAt: string | null };

export default function DirectApplicationPage() {
  const params = useParams<{ jobId: string }>();
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [cvs, setCvs] = useState<Document[]>([]);
  const [letters, setLetters] = useState<Document[]>([]);
  const [cvId, setCvId] = useState('');
  const [letterId, setLetterId] = useState('');
  const [supportingDocumentIds, setSupportingDocumentIds] = useState<string[]>([]);
  const [coverMessage, setCoverMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cvPreview, setCvPreview] = useState<string | null>(null);
  const [letterPreview, setLetterPreview] = useState<string | null>(null);
  const [reviewedCvId, setReviewedCvId] = useState('');
  const [reviewedLetterId, setReviewedLetterId] = useState('');
  const [reviewingDocument, setReviewingDocument] = useState<'cv' | 'letter' | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [jobResponse, cvResponse, letterResponse] = await Promise.all([
          candidateApi.get<{ data: Job }>(`/jobs/${params.jobId}`),
          candidateApi.get<{ data: Document[] }>('/profile/cvs'),
          candidateApi.get<{ data: Document[] }>('/profile/letters'),
        ]);
        setJob(jobResponse.data);
        setCvs(cvResponse.data.filter((item) => item.status !== 'ARCHIVED'));
        setLetters(letterResponse.data.filter((item) => item.status !== 'ARCHIVED'));
      } catch (error) {
        if (error instanceof CandidateApiError && error.status === 401) {
          router.replace(`/career/login?next=/career/apply/${params.jobId}`);
          return;
        }
        toast.error('Application form could not be loaded', error instanceof Error ? error.message : undefined);
      } finally {
        setNow(Date.now());
        setLoading(false);
      }
    }
    void load();
  }, [params.jobId, router]);

  async function reviewCv() {
    if (!cvId) return;
    setReviewingDocument('cv');
    try {
      const response = await candidateApi.get<{ data: { content: unknown } }>(`/profile/cvs/${cvId}`);
      setCvPreview(JSON.stringify(response.data.content ?? {}, null, 2));
      setReviewedCvId(cvId);
    } catch (error) {
      toast.error('CV could not be previewed', error instanceof Error ? error.message : undefined);
    } finally {
      setReviewingDocument(null);
    }
  }

  async function reviewLetter() {
    if (!letterId) return;
    setReviewingDocument('letter');
    try {
      const response = await candidateApi.get<{ data: { content: string } }>(`/profile/letters/${letterId}`);
      setLetterPreview(response.data.content);
      setReviewedLetterId(letterId);
    } catch (error) {
      toast.error('Application letter could not be previewed', error instanceof Error ? error.message : undefined);
    } finally {
      setReviewingDocument(null);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!job || !consent) return;
    if (cvId && reviewedCvId !== cvId) {
      toast.error('Review your selected CV before submitting');
      return;
    }
    if (letterId && reviewedLetterId !== letterId) {
      toast.error('Review your selected application letter before submitting');
      return;
    }
    setSubmitting(true);
    try {
      const response = await candidateApi.post<{ data: { referenceNumber: string } }>('/applications/direct', { jobId: job.id, cvId: cvId || undefined, applicationLetterId: letterId || undefined, supportingDocumentIds, coverMessage: coverMessage || undefined, consent: true });
      toast.success('Application submitted', `Reference: ${response.data.referenceNumber}`);
      router.replace('/career/applications');
    } catch (error) {
      toast.error('Application could not be submitted', error instanceof Error ? error.message : undefined);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" label="Loading application form…" /></div>;
  if (!job) return <main className="mx-auto max-w-2xl px-4 py-10"><p className="text-sm text-muted">The vacancy could not be loaded.</p></main>;
  if (job.applicationMode === 'EXTERNAL') return <main className="mx-auto max-w-2xl px-4 py-10"><h1 className="text-2xl font-bold text-ink">Direct applications unavailable</h1><p className="mt-2 text-sm text-muted">This vacancy is handled through an external application destination.</p><Link href="/jobs" className="mt-5 inline-block text-sm font-semibold text-brand hover:underline">← Browse vacancies</Link></main>;

  const deadlinePassed = job.deadlineAt && now !== null && new Date(job.deadlineAt).getTime() < now;
  if (deadlinePassed) return <main className="mx-auto max-w-2xl px-4 py-10"><h1 className="text-2xl font-bold text-ink">Application deadline passed</h1><p className="mt-2 text-sm text-muted">This vacancy is no longer accepting applications. The deadline was {new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(job.deadlineAt!))}.</p><Link href="/jobs" className="mt-5 inline-block text-sm font-semibold text-brand hover:underline">← Browse vacancies</Link></main>;

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <Link href={`/jobs/${params.jobId}`} className="text-sm font-semibold text-brand hover:underline">← Back to vacancy</Link>
      <h1 className="mt-4 text-2xl font-bold text-ink">Review your application</h1>
      <p className="mt-1 text-sm text-muted">{job.title}{job.employerName ? ` · ${job.employerName}` : ''}</p>
      <form onSubmit={(event) => void submit(event)} className="mt-7 space-y-5 rounded-2xl border border-line bg-bg p-6 shadow-sm">
        <div>
          <label htmlFor="cv" className="text-sm font-semibold text-ink">CV {job.requiresCv ? '(required)' : '(optional)'}</label>
          <select id="cv" value={cvId} onChange={(event) => { const id = event.target.value; setCvId(id); setSupportingDocumentIds((current) => current.filter((supportId) => supportId !== id)); setReviewedCvId(''); setCvPreview(null); }} required={job.requiresCv} className="mt-2 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink"><option value="">Select a CV</option>{cvs.map((item) => <option key={item.id} value={item.id}>{item.name ?? 'Untitled CV'} · {new Date(item.updatedAt).toLocaleDateString()}</option>)}</select>
          {cvs.length === 0 ? <Link href="/career" className="mt-2 inline-block text-xs font-semibold text-brand hover:underline">Create a CV in your career workspace</Link> : null}
          {cvId ? <Button type="button" variant="outline" size="sm" className="mt-2" loading={reviewingDocument === 'cv'} disabled={reviewingDocument !== null} onClick={() => void reviewCv()}>Review selected CV</Button> : null}
          {cvPreview !== null ? <details open className="mt-3 rounded-lg border border-line bg-surface p-3"><summary className="cursor-pointer text-sm font-semibold text-ink">CV content reviewed</summary><pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs text-muted">{cvPreview}</pre></details> : null}
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-ink">Additional supporting documents (optional, up to 5)</legend>
          <p className="text-xs text-muted">Choose saved CVs or application letters to attach as supporting material. Waliin Jobs stores a private snapshot with this application.</p>
          {[...cvs.filter((item) => item.id !== cvId).map((item) => ({ id: item.id, label: `${item.name ?? 'Untitled CV'} · CV` })), ...letters.filter((item) => item.id !== letterId).map((item) => ({ id: item.id, label: `${item.title ?? 'Untitled letter'} · application letter` }))].map((item) => (
            <label key={item.id} className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={supportingDocumentIds.includes(item.id)} disabled={!supportingDocumentIds.includes(item.id) && supportingDocumentIds.length >= 5} onChange={(event) => setSupportingDocumentIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} />{item.label}</label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="letter" className="text-sm font-semibold text-ink">Application letter {job.requiresApplicationLetter ? '(required)' : '(optional)'}</label>
          <select id="letter" value={letterId} onChange={(event) => { const id = event.target.value; setLetterId(id); setSupportingDocumentIds((current) => current.filter((supportId) => supportId !== id)); setReviewedLetterId(''); setLetterPreview(null); }} required={job.requiresApplicationLetter} className="mt-2 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink"><option value="">Select an application letter</option>{letters.map((item) => <option key={item.id} value={item.id}>{item.title ?? 'Untitled letter'} · {new Date(item.updatedAt).toLocaleDateString()}</option>)}</select>
          {letterId ? <Button type="button" variant="outline" size="sm" className="mt-2" loading={reviewingDocument === 'letter'} disabled={reviewingDocument !== null} onClick={() => void reviewLetter()}>Review selected application letter</Button> : null}
          {letterPreview !== null ? <details open className="mt-3 rounded-lg border border-line bg-surface p-3"><summary className="cursor-pointer text-sm font-semibold text-ink">Application letter reviewed</summary><p className="mt-3 whitespace-pre-wrap text-sm text-muted">{letterPreview}</p></details> : null}
        </div>
        <div><label htmlFor="cover-message" className="text-sm font-semibold text-ink">Optional cover message</label><Textarea id="cover-message" rows={5} maxLength={4000} value={coverMessage} onChange={(event) => setCoverMessage(event.target.value)} className="mt-2" /></div>
        <label className="flex items-start gap-2 text-sm text-muted"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" required /><span>I confirm that the information and documents selected above are mine and may be submitted for this vacancy.</span></label>
        <Button type="submit" loading={submitting} disabled={!consent || (!!cvId && reviewedCvId !== cvId) || (!!letterId && reviewedLetterId !== letterId)}>Submit application</Button>
      </form>
    </main>
  );
}
