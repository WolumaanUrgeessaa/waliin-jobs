'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { candidateApi, CandidateApiError } from '@/lib/candidateApi';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { Textarea } from '@/components/ui/Textarea';
import { toast } from '@/lib/toast';

type StatusChange = { id: string; previousStatus: string | null; newStatus: string; explanation: string | null; createdAt: string };
type DocumentSnapshot = { id: string; documentType: string; snapshot: Record<string, unknown>; createdAt: string };
type Interview = { id: string; title: string; type: string; startsAt: string; timezone: string; location: string | null; meetingUrl: string | null; instructions: string | null; status: string };
type Reminder = { id: string; dueAt: string; note: string; status: string };
type PrivateNote = { id: string; content: string; createdAt: string };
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
  job: { id: string; slug: string; title: string; employerName: string | null; deadlineAt: string | null };
  documents: DocumentSnapshot[];
  statusHistory: StatusChange[];
  interviews: Interview[];
  reminders: Reminder[];
  notes: PrivateNote[];
};

function titleCase(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value: string | null, timezone?: string) {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', ...(timezone ? { timeZone: timezone } : {}) }).format(new Date(value));
  } catch {
    return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  }
}

export default function CandidateApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [application, setApplication] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [noteText, setNoteText] = useState('');
  const [reminderNote, setReminderNote] = useState('');
  const [reminderAt, setReminderAt] = useState('');
  const [busy, setBusy] = useState(false);

  const loadApplication = useCallback(async () => {
    try {
      const response = await candidateApi.get<{ data: Application }>(`/applications/${params.id}`);
      setApplication(response.data);
    } catch (error) {
      if (error instanceof CandidateApiError && error.status === 401) {
        router.replace(`/career/login?next=/career/applications/${params.id}`);
        return;
      }
      toast.error('Application details could not be loaded', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [params.id, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadApplication(), 0);
    return () => window.clearTimeout(timer);
  }, [loadApplication]);

  async function addNote(event: React.FormEvent) {
    event.preventDefault();
    if (!application || !noteText.trim()) return;
    setBusy(true);
    try {
      const response = await candidateApi.post<{ data: PrivateNote }>(`/applications/${application.id}/notes`, { content: noteText.trim() });
      setApplication((current) => current ? { ...current, notes: [response.data, ...current.notes] } : current);
      setNoteText('');
      toast.success('Private note saved');
    } catch (error) {
      toast.error('Note could not be saved', error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function addReminder(event: React.FormEvent) {
    event.preventDefault();
    if (!application || !reminderAt || !reminderNote.trim()) return;
    setBusy(true);
    try {
      const response = await candidateApi.post<{ data: Reminder }>(`/applications/${application.id}/reminders`, { dueAt: new Date(reminderAt).toISOString(), note: reminderNote.trim() });
      setApplication((current) => current ? { ...current, reminders: [...current.reminders, response.data].sort((a, b) => a.dueAt.localeCompare(b.dueAt)) } : current);
      setReminderAt('');
      setReminderNote('');
      toast.success('Follow-up reminder saved');
    } catch (error) {
      toast.error('Reminder could not be saved', error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function updateReminder(reminder: Reminder, status: 'COMPLETED' | 'CANCELLED') {
    if (!application) return;
    try {
      const response = await candidateApi.patch<{ data: Reminder }>(`/applications/${application.id}/reminders/${reminder.id}`, { status });
      setApplication((current) => current ? { ...current, reminders: current.reminders.map((item) => item.id === reminder.id ? response.data : item) } : current);
    } catch (error) {
      toast.error('Reminder could not be updated', error instanceof Error ? error.message : undefined);
    }
  }

  async function confirmInterview(interview: Interview) {
    if (!application) return;
    try {
      const response = await candidateApi.patch<{ data: Interview }>(`/applications/${application.id}/interviews/${interview.id}/confirm`, {});
      setApplication((current) => current ? { ...current, interviews: current.interviews.map((item) => item.id === interview.id ? { ...item, status: response.data.status } : item) } : current);
      toast.success('Interview attendance confirmed');
    } catch (error) {
      toast.error('Interview could not be confirmed', error instanceof Error ? error.message : undefined);
    }
  }

  async function updateExternalStatus(status: 'SUBMITTED' | 'UNDER_REVIEW' | 'WITHDRAWN') {
    if (!application || application.applicationType !== 'EXTERNAL' || status === application.status) return;
    try {
      const response = await candidateApi.patch<{ data: Application }>(`/applications/${application.id}/external-status`, { status, explanation: 'Candidate updated their personal external-application tracking status.' });
      setApplication((current) => current ? { ...current, status: response.data.status, statusHistory: response.data.statusHistory } : current);
      toast.success('Your tracking status was updated');
    } catch (error) {
      toast.error('Tracking status could not be updated', error instanceof Error ? error.message : undefined);
    }
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" label="Loading application details…" /></div>;
  if (!application) return <main className="mx-auto max-w-4xl px-4 py-10"><p className="text-sm text-muted">Application not found.</p><Link href="/career/applications" className="mt-4 inline-block text-sm font-semibold text-brand hover:underline">← My applications</Link></main>;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Link href="/career/applications" className="text-sm font-semibold text-brand hover:underline">← My applications</Link>
      <header className="mt-4 flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div><h1 className="text-2xl font-bold text-ink">{application.job.title}</h1><p className="mt-1 text-sm text-muted">{application.job.employerName ?? 'Employer not specified'} · {application.referenceNumber}</p></div>
        <span className="rounded-full bg-brand-light px-3 py-1 text-sm font-semibold text-brand">{titleCase(application.status)}</span>
      </header>
      <Link href={`/career?jobId=${encodeURIComponent(application.job.id)}&applicationId=${encodeURIComponent(application.id)}#application-letters`} className="mt-4 inline-flex rounded-lg border border-brand px-4 py-2 text-sm font-semibold text-brand hover:bg-brand-light">Draft a letter for this application</Link>
      <dl className="mt-5 grid gap-3 rounded-xl border border-line bg-surface p-4 text-sm sm:grid-cols-3">
        <div><dt className="text-muted">Tracking type</dt><dd className="font-semibold text-ink">{application.applicationType === 'DIRECT' ? 'Submitted through Waliin Jobs' : 'External submission recorded by you'}</dd></div>
        <div><dt className="text-muted">Method</dt><dd className="font-semibold text-ink">{titleCase(application.submissionMethod)}</dd></div>
        <div><dt className="text-muted">Submitted</dt><dd className="font-semibold text-ink">{formatDate(application.externalSubmittedAt ?? application.submittedAt)}</dd></div>
      </dl>
      {application.applicationType === 'EXTERNAL' ? <p className="mt-3 text-xs text-muted">This is your personal tracking record. It does not verify employer receipt or a recruitment decision.{application.externalDestination ? <> <a href={application.externalDestination.startsWith('http') ? application.externalDestination : `mailto:${application.externalDestination}`} target={application.externalDestination.startsWith('http') ? '_blank' : undefined} rel={application.externalDestination.startsWith('http') ? 'noopener noreferrer external' : undefined} className="font-semibold text-brand hover:underline">Open recorded destination</a></> : null}</p> : null}
      {application.applicationType === 'EXTERNAL' ? <label className="mt-3 block text-sm font-medium text-ink">Your self-reported tracking status<select value={application.status} onChange={(event) => void updateExternalStatus(event.target.value as 'SUBMITTED' | 'UNDER_REVIEW' | 'WITHDRAWN')} className="mt-1 block rounded-lg border border-line bg-bg px-3 py-2 text-sm"><option value="SUBMITTED">Submitted</option><option value="UNDER_REVIEW">I believe it is under review</option><option value="WITHDRAWN">No longer tracking / withdrawn</option></select><span className="mt-1 block text-xs text-muted">This updates your own record and is not an employer-verified decision.</span></label> : null}
      {application.coverMessage ? <section className="mt-6 rounded-xl border border-line p-4"><h2 className="font-semibold text-ink">Your cover message</h2><p className="mt-2 whitespace-pre-wrap text-sm text-muted">{application.coverMessage}</p></section> : null}

      <section className="mt-8"><h2 className="text-lg font-bold text-ink">Status history</h2><ol className="mt-3 space-y-3 border-l-2 border-line pl-4">{application.statusHistory.map((item) => <li key={item.id} className="relative"><span className="absolute -left-[1.38rem] top-1 h-2 w-2 rounded-full bg-brand" /><p className="font-semibold text-ink">{titleCase(item.newStatus)}</p><p className="text-xs text-muted">{formatDate(item.createdAt)}{item.explanation ? ` · ${item.explanation}` : ''}</p></li>)}</ol></section>

      <section className="mt-8"><h2 className="text-lg font-bold text-ink">Submitted document snapshots</h2>{application.documents.length ? <div className="mt-3 space-y-3">{application.documents.map((document) => { const snapshot = document.snapshot ?? {}; const name = String(snapshot.name ?? snapshot.title ?? titleCase(document.documentType)); return <details key={document.id} className="rounded-xl border border-line p-4"><summary className="cursor-pointer font-semibold text-ink">{name} · {titleCase(document.documentType)}</summary><pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-3 text-xs text-muted">{JSON.stringify(snapshot.content ?? snapshot, null, 2)}</pre></details>; })}</div> : <p className="mt-2 text-sm text-muted">No document snapshots are attached to this application.</p>}</section>

      <section className="mt-8"><h2 className="text-lg font-bold text-ink">Interviews</h2>{application.interviews.length ? <div className="mt-3 space-y-3">{application.interviews.map((interview) => <article key={interview.id} className="rounded-xl border border-line p-4"><div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-semibold text-ink">{interview.title}</h3><p className="text-sm text-muted">{titleCase(interview.type)} · {formatDate(interview.startsAt, interview.timezone)} ({interview.timezone})</p></div><span className="text-sm font-semibold text-brand">{titleCase(interview.status)}</span></div>{interview.location ? <p className="mt-2 text-sm text-muted">Location: {interview.location}</p> : null}{interview.meetingUrl ? <a href={interview.meetingUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">Open meeting link ↗</a> : null}{interview.instructions ? <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{interview.instructions}</p> : null}{['SCHEDULED', 'RESCHEDULED'].includes(interview.status) ? <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void confirmInterview(interview)}>Confirm attendance</Button> : null}</article>)}</div> : <p className="mt-2 text-sm text-muted">No interviews have been shared with you yet.</p>}</section>

      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <section><h2 className="text-lg font-bold text-ink">Private notes</h2><p className="mt-1 text-xs text-muted">Only you can see these notes.</p><form onSubmit={(event) => void addNote(event)} className="mt-3 space-y-3"><Textarea rows={3} maxLength={4000} value={noteText} onChange={(event) => setNoteText(event.target.value)} placeholder="Add a private note…" /><Button type="submit" size="sm" loading={busy} disabled={!noteText.trim()}>Save note</Button></form><ul className="mt-4 space-y-3">{application.notes.map((note) => <li key={note.id} className="rounded-lg bg-surface p-3"><p className="whitespace-pre-wrap text-sm text-ink">{note.content}</p><time className="mt-1 block text-xs text-muted">{formatDate(note.createdAt)}</time></li>)}</ul></section>
        <section><h2 className="text-lg font-bold text-ink">Follow-up reminders</h2><form onSubmit={(event) => void addReminder(event)} className="mt-3 space-y-3"><label className="block text-sm font-medium text-ink">Reminder date and time<input type="datetime-local" required value={reminderAt} onChange={(event) => setReminderAt(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm" /></label><Textarea rows={2} maxLength={1000} value={reminderNote} onChange={(event) => setReminderNote(event.target.value)} placeholder="What should you follow up on?" /><Button type="submit" size="sm" loading={busy} disabled={!reminderAt || !reminderNote.trim()}>Add reminder</Button></form><ul className="mt-4 space-y-3">{application.reminders.map((reminder) => <li key={reminder.id} className="rounded-lg bg-surface p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-semibold text-ink">{formatDate(reminder.dueAt)}</p><p className="text-sm text-muted">{reminder.note}</p><p className="mt-1 text-xs text-muted">{titleCase(reminder.status)}</p></div>{reminder.status === 'PENDING' ? <div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void updateReminder(reminder, 'COMPLETED')}>Done</Button><Button type="button" size="sm" variant="outline" onClick={() => void updateReminder(reminder, 'CANCELLED')}>Cancel</Button></div> : null}</div></li>)}</ul></section>
      </div>
    </main>
  );
}
