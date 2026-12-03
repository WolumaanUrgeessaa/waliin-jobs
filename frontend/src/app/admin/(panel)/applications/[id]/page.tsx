'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { Textarea } from '@/components/ui/Textarea';
import { toast } from '@/lib/toast';

type History = { id: string; previousStatus: string | null; newStatus: string; explanation: string | null; createdAt: string; actor?: { name: string | null; email: string } | null };
type Interview = { id: string; title: string; type: string; startsAt: string; timezone: string; location: string | null; meetingUrl: string | null; instructions: string | null; status: string; feedback: string | null; outcome: string | null; updatedAt: string };
type Note = { id: string; content: string; createdAt: string; author: { name: string | null; email: string } };
type DocumentSnapshot = { id: string; documentType: string; snapshot: Record<string, unknown>; createdAt: string };
type Application = {
  id: string;
  referenceNumber: string;
  applicationType: 'DIRECT' | 'EXTERNAL';
  submissionMethod: string;
  status: string;
  submittedAt: string | null;
  externalSubmittedAt: string | null;
  externalDestination: string | null;
  coverMessage: string | null;
  job: { id: string; slug: string; title: string; employerName: string | null; applicationMode: string; applicationInstructions: string | null };
  profile: { id: string; user: { id: string; name: string | null; email: string } };
  documents: DocumentSnapshot[];
  statusHistory: History[];
  interviews: Interview[];
  notes: Note[];
};

const statuses = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'];
const interviewTypes = ['PHONE', 'VIDEO', 'IN_PERSON', 'PANEL', 'OTHER'];

function label(value: string) { return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, (letter) => letter.toUpperCase()); }
function date(value: string | null, timezone?: string) {
  if (!value) return '—';
  try { return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', ...(timezone ? { timeZone: timezone } : {}) }).format(new Date(value)); }
  catch { return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); }
}

function dateTimeInputInZone(value: string, timezone: string) {
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value));
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
  } catch {
    return new Date(value).toISOString().slice(0, 16);
  }
}

function dateTimeInputToUtc(value: string, timezone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error('Enter a valid interview date and time.');
  const [, year, month, day, hour, minute] = match;
  const targetUtc = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  let candidate = targetUtc;
  const formatter = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = formatter.formatToParts(new Date(candidate));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const representedUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    const adjustment = targetUtc - representedUtc;
    candidate += adjustment;
    if (adjustment === 0) break;
  }
  const resolvedParts = formatter.formatToParts(new Date(candidate));
  const resolvedValue = (type: string) => resolvedParts.find((part) => part.type === type)?.value ?? '';
  const resolvedLocalTime = `${resolvedValue('year')}-${resolvedValue('month')}-${resolvedValue('day')}T${resolvedValue('hour')}:${resolvedValue('minute')}`;
  if (resolvedLocalTime !== `${year}-${month}-${day}T${hour}:${minute}`) {
    throw new Error('That local time does not exist in the selected time zone. Choose another time.');
  }
  return new Date(candidate).toISOString();
}

function InterviewEditor({ applicationId, item, onSaved }: { applicationId: string; item: Interview; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState(() => ({
    title: item.title,
    type: item.type,
    startsAt: dateTimeInputInZone(item.startsAt, item.timezone),
    timezone: item.timezone,
    location: item.location ?? '',
    meetingUrl: item.meetingUrl ?? '',
    instructions: item.instructions ?? '',
    status: item.status,
    feedback: item.feedback ?? '',
    outcome: item.outcome ?? '',
  }));
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await adminApi.patch(`/api/v1/admin/applications/${applicationId}/interviews/${item.id}`, {
        ...draft,
        startsAt: dateTimeInputToUtc(draft.startsAt, draft.timezone),
        location: draft.location.trim() || null,
        meetingUrl: draft.meetingUrl.trim() || null,
        instructions: draft.instructions.trim() || null,
        feedback: draft.feedback.trim() || null,
        outcome: draft.outcome.trim() || null,
      });
      toast.success('Interview updated');
      await onSaved();
    } catch (error) {
      toast.error('Interview could not be updated', error instanceof Error ? error.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="mt-4 border-t border-line pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand">Edit / reschedule interview</summary>
      <form onSubmit={(event) => void save(event)} className="mt-3 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-muted">Title<input required maxLength={200} value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Type<select value={draft.type} onChange={(event) => setDraft((current) => ({ ...current, type: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">{interviewTypes.map((type) => <option key={type} value={type}>{label(type)}</option>)}</select></label>
          <label className="text-xs font-medium text-muted">Start date and time ({draft.timezone})<input type="datetime-local" required value={draft.startsAt} onChange={(event) => setDraft((current) => ({ ...current, startsAt: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Time zone<input required maxLength={100} value={draft.timezone} onChange={(event) => setDraft((current) => ({ ...current, timezone: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Location<input maxLength={500} value={draft.location} onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Meeting URL<input type="url" maxLength={2000} value={draft.meetingUrl} onChange={(event) => setDraft((current) => ({ ...current, meetingUrl: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Interview status<select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">{['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED'].map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>
        </div>
        <label className="block text-xs font-medium text-muted">Instructions<textarea maxLength={4000} rows={2} value={draft.instructions} onChange={(event) => setDraft((current) => ({ ...current, instructions: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-muted">Feedback<textarea maxLength={4000} rows={2} value={draft.feedback} onChange={(event) => setDraft((current) => ({ ...current, feedback: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label><label className="text-xs font-medium text-muted">Outcome<textarea maxLength={2000} rows={2} value={draft.outcome} onChange={(event) => setDraft((current) => ({ ...current, outcome: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label></div>
        <Button type="submit" size="sm" loading={saving}>Save interview changes</Button>
      </form>
    </details>
  );
}

export default function AdminApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const [application, setApplication] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [interview, setInterview] = useState({ title: '', type: 'OTHER', startsAt: '', timezone: 'Africa/Addis_Ababa', location: '', meetingUrl: '', instructions: '' });

  const load = useCallback(async () => {
    try {
      const result = await adminApi.get<{ data: Application }>(`/api/v1/admin/applications/${params.id}`);
      setApplication(result.data);
    } catch (error) {
      toast.error('Application could not be loaded', error instanceof Error ? error.message : undefined);
    } finally { setLoading(false); }
  }, [params.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function changeStatus(status: string) {
    if (!application || status === application.status) return;
    setBusy(true);
    try {
      await adminApi.patch(`/api/v1/admin/applications/${application.id}/status`, { status, explanation: 'Updated from the application review workspace.' });
      toast.success('Application status updated');
      await load();
    } catch (error) { toast.error('Status change was not accepted', error instanceof Error ? error.message : undefined); }
    finally { setBusy(false); }
  }

  async function scheduleInterview(event: React.FormEvent) {
    event.preventDefault();
    if (!application || !interview.title.trim() || !interview.startsAt) return;
    setBusy(true);
    try {
      await adminApi.post(`/api/v1/admin/applications/${application.id}/interviews`, {
        ...interview,
        startsAt: dateTimeInputToUtc(interview.startsAt, interview.timezone),
        location: interview.location || undefined,
        meetingUrl: interview.meetingUrl || undefined,
        instructions: interview.instructions || undefined,
      });
      setInterview({ title: '', type: 'OTHER', startsAt: '', timezone: 'Africa/Addis_Ababa', location: '', meetingUrl: '', instructions: '' });
      toast.success('Interview scheduled');
      await load();
    } catch (error) { toast.error('Interview could not be scheduled', error instanceof Error ? error.message : undefined); }
    finally { setBusy(false); }
  }

  async function updateInterviewStatus(item: Interview, status: string) {
    if (!application || status === item.status) return;
    try {
      await adminApi.patch(`/api/v1/admin/applications/${application.id}/interviews/${item.id}`, { status });
      await load();
      toast.success('Interview updated');
    } catch (error) { toast.error('Interview could not be updated', error instanceof Error ? error.message : undefined); }
  }

  async function addNote(event: React.FormEvent) {
    event.preventDefault();
    if (!application || !note.trim()) return;
    setBusy(true);
    try {
      await adminApi.post(`/api/v1/admin/applications/${application.id}/notes`, { content: note.trim() });
      setNote('');
      await load();
      toast.success('Internal note saved');
    } catch (error) { toast.error('Internal note could not be saved', error instanceof Error ? error.message : undefined); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="flex items-center gap-3 py-8 text-sm text-muted"><Spinner size="sm" label="" /> Loading application…</div>;
  if (!application) return <div><Link href="/admin/applications" className="text-sm font-semibold text-brand hover:underline">← Applications</Link><p className="mt-4 text-sm text-muted">Application not found or unavailable.</p></div>;

  return (
    <div className="space-y-7">
      <Link href="/admin/applications" className="text-sm font-semibold text-brand hover:underline">← Applications</Link>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5"><div><h1 className="font-display text-xl font-bold text-ink">{application.job.title}</h1><p className="mt-1 text-sm text-muted">{application.referenceNumber} · {application.profile.user.name ?? 'Unnamed candidate'} · {application.profile.user.email}</p></div><label className="text-xs font-medium text-muted">Status<select value={application.status} disabled={busy} onChange={(event) => void changeStatus(event.target.value)} className="mt-1 block rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">{statuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label></header>
      <div className="grid gap-4 md:grid-cols-2"><section className="rounded-xl border border-line p-4"><h2 className="font-semibold text-ink">Candidate & vacancy</h2><dl className="mt-3 space-y-2 text-sm"><div><dt className="text-muted">Candidate</dt><dd className="text-ink">{application.profile.user.name ?? 'Unnamed candidate'} ({application.profile.user.email})</dd></div><div><dt className="text-muted">Application type</dt><dd className="text-ink">{label(application.applicationType)} · {label(application.submissionMethod)}</dd></div><div><dt className="text-muted">Submitted</dt><dd className="text-ink">{date(application.externalSubmittedAt ?? application.submittedAt)}</dd></div></dl></section><section className="rounded-xl border border-line p-4"><h2 className="font-semibold text-ink">Application history</h2><ol className="mt-3 space-y-2">{application.statusHistory.map((item) => <li key={item.id} className="text-sm"><span className="font-semibold text-ink">{label(item.newStatus)}</span><span className="text-muted"> · {date(item.createdAt)}{item.actor?.name ? ` · ${item.actor.name}` : ''}</span>{item.explanation ? <p className="text-xs text-muted">{item.explanation}</p> : null}</li>)}</ol></section></div>
      {application.coverMessage ? <section className="rounded-xl border border-line p-4"><h2 className="font-semibold text-ink">Candidate cover message</h2><p className="mt-2 whitespace-pre-wrap text-sm text-muted">{application.coverMessage}</p></section> : null}
      <section><h2 className="text-lg font-bold text-ink">Submitted document snapshots</h2>{application.documents.length ? <div className="mt-3 space-y-3">{application.documents.map((document) => <details key={document.id} className="rounded-xl border border-line p-4"><summary className="cursor-pointer font-semibold text-ink">{String(document.snapshot.name ?? document.snapshot.title ?? label(document.documentType))} · {label(document.documentType)}</summary><pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-3 text-xs text-muted">{JSON.stringify(document.snapshot.content ?? document.snapshot, null, 2)}</pre></details>)}</div> : <p className="mt-2 text-sm text-muted">No submitted document snapshots.</p>}</section>
      <section><h2 className="text-lg font-bold text-ink">Interviews</h2><div className="mt-3 space-y-3">{application.interviews.map((item) => <article key={item.id} className="rounded-xl border border-line p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-ink">{item.title}</h3><p className="text-sm text-muted">{label(item.type)} · {date(item.startsAt, item.timezone)} ({item.timezone})</p></div><select value={item.status} aria-label={`Interview status for ${item.title}`} onChange={(event) => void updateInterviewStatus(item, event.target.value)} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">{['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED'].map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></div>{item.location ? <p className="mt-2 text-sm text-muted">Location: {item.location}</p> : null}{item.meetingUrl ? <a href={item.meetingUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">Meeting link ↗</a> : null}{item.instructions ? <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{item.instructions}</p> : null}{item.feedback ? <p className="mt-2 text-sm text-muted">Feedback: {item.feedback}</p> : null}{item.outcome ? <p className="text-sm text-muted">Outcome: {item.outcome}</p> : null}<InterviewEditor key={item.updatedAt} applicationId={application.id} item={item} onSaved={load} /></article>)}{application.interviews.length === 0 ? <p className="text-sm text-muted">No interviews scheduled.</p> : null}</div>
        <form onSubmit={(event) => void scheduleInterview(event)} className="mt-5 rounded-xl border border-line bg-surface p-4"><h3 className="font-semibold text-ink">Schedule interview</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-muted">Title<input required maxLength={200} value={interview.title} onChange={(event) => setInterview((current) => ({ ...current, title: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label><label className="text-xs font-medium text-muted">Type<select value={interview.type} onChange={(event) => setInterview((current) => ({ ...current, type: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">{interviewTypes.map((type) => <option key={type} value={type}>{label(type)}</option>)}</select></label><label className="text-xs font-medium text-muted">Date and time<input type="datetime-local" required value={interview.startsAt} onChange={(event) => setInterview((current) => ({ ...current, startsAt: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label><label className="text-xs font-medium text-muted">Time zone<input required maxLength={100} value={interview.timezone} onChange={(event) => setInterview((current) => ({ ...current, timezone: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label><label className="text-xs font-medium text-muted">Location<input maxLength={500} value={interview.location} onChange={(event) => setInterview((current) => ({ ...current, location: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label><label className="text-xs font-medium text-muted">Meeting URL<input type="url" maxLength={2000} value={interview.meetingUrl} onChange={(event) => setInterview((current) => ({ ...current, meetingUrl: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label></div><label className="mt-3 block text-xs font-medium text-muted">Instructions<textarea maxLength={4000} rows={3} value={interview.instructions} onChange={(event) => setInterview((current) => ({ ...current, instructions: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label><Button type="submit" size="sm" className="mt-3" loading={busy} disabled={!interview.title.trim() || !interview.startsAt}>Schedule interview</Button></form>
      </section>
      <section><h2 className="text-lg font-bold text-ink">Internal recruitment notes</h2><p className="mt-1 text-xs text-muted">These notes are visible only to administrators and editors.</p><form onSubmit={(event) => void addNote(event)} className="mt-3 space-y-3"><Textarea rows={3} maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add an internal note…" /><Button type="submit" size="sm" loading={busy} disabled={!note.trim()}>Save internal note</Button></form><ul className="mt-4 space-y-3">{application.notes.map((item) => <li key={item.id} className="rounded-lg bg-surface p-3"><p className="whitespace-pre-wrap text-sm text-ink">{item.content}</p><p className="mt-1 text-xs text-muted">{item.author.name ?? item.author.email} · {date(item.createdAt)}</p></li>)}</ul></section>
    </div>
  );
}
