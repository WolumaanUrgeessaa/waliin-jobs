'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { EmployerApiError, employerApi } from '@/lib/employerApi';
import { dateTimeInputInZone, dateTimeInputToUtc } from '@/lib/interviewDates';

type ApplicationStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'SHORTLISTED'
  | 'ASSESSMENT'
  | 'INTERVIEW_SCHEDULED'
  | 'INTERVIEW_COMPLETED'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED'
  | 'WITHDRAWN';

type EmployerOrganization = { id: string; name: string; role: 'OWNER' | 'RECRUITER' };
type EmployerJob = { id: string; title: string };
type EmployerInterview = {
  id: string;
  title: string;
  type: string;
  startsAt: string;
  timezone: string;
  location: string | null;
  meetingUrl: string | null;
  instructions: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};
type EmployerApplicationNote = {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  author: { id: string; name: string | null };
};
type EmployerApplication = {
  id: string;
  referenceNumber: string;
  applicationType: 'DIRECT';
  status: ApplicationStatus;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  job: { id: string; slug: string; title: string; city: string | null; region: string | null };
  profile: {
    id: string;
    headline: string | null;
    currentTitle: string | null;
    user: { id: string; name: string | null };
  };
  allowedNextStatuses: ApplicationStatus[];
};
type EmployerApplicationDetail = EmployerApplication & {
  submissionMethod: string;
  coverMessage: string | null;
  consentAcceptedAt: string | null;
  job: EmployerApplication['job'] & { employerName: string | null };
  profile: EmployerApplication['profile'] & {
    location: string | null;
    yearsExperience: number | null;
    user: EmployerApplication['profile']['user'] & { email: string };
  };
  documents: Array<{ id: string; documentType: string; snapshot: unknown; createdAt: string }>;
  statusHistory: Array<{
    id: string;
    previousStatus: ApplicationStatus | null;
    newStatus: ApplicationStatus;
    explanation: string | null;
    createdAt: string;
    actor: { name: string | null } | null;
  }>;
  interviews: EmployerInterview[];
  notes: EmployerApplicationNote[];
};
type ApplicationListResponse = {
  data: EmployerApplication[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
};

const FILTER_STATUSES: ApplicationStatus[] = [
  'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED',
  'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN',
];
const STATUS_VARIANTS: Record<ApplicationStatus, BadgeVariant> = {
  SUBMITTED: 'muted',
  UNDER_REVIEW: 'info',
  SHORTLISTED: 'brand',
  ASSESSMENT: 'warning',
  INTERVIEW_SCHEDULED: 'warning',
  INTERVIEW_COMPLETED: 'info',
  OFFERED: 'success',
  HIRED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'muted',
};

function titleCase(value: string): string {
  return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export default function EmployerApplicationsPage() {
  const { organizationId } = useParams<{ organizationId: string }>();
  const router = useRouter();
  const [organization, setOrganization] = useState<EmployerOrganization | null>(null);
  const [jobs, setJobs] = useState<EmployerJob[]>([]);
  const [applications, setApplications] = useState<EmployerApplication[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const selectedIdRef = useRef('');
  const [detail, setDetail] = useState<EmployerApplicationDetail | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [jobFilter, setJobFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [listRefreshToken, setListRefreshToken] = useState(0);
  const [targetStatus, setTargetStatus] = useState<ApplicationStatus | ''>('');
  const [explanation, setExplanation] = useState('');
  const [savingInterview, setSavingInterview] = useState(false);
  const [cancellingInterviewId, setCancellingInterviewId] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [newInterviewDraft, setNewInterviewDraft] = useState({
    title: '',
    type: 'VIDEO',
    startsAt: '',
    timezone: 'Africa/Addis_Ababa',
    location: '',
    meetingUrl: '',
    instructions: '',
  });

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        employerApi.get<{ data: EmployerOrganization }>(`/api/v1/employer/organizations/${organizationId}`),
        employerApi.get<{ data: EmployerJob[] }>(`/api/v1/employer/organizations/${organizationId}/jobs`),
      ]).then(([organizationResponse, jobsResponse]) => {
        if (!active) return;
        setOrganization(organizationResponse.data);
        setJobs(jobsResponse.data.map((job) => ({ id: job.id, title: job.title })));
      }).catch((reason: unknown) => {
        if (!active) return;
        if (reason instanceof EmployerApiError && reason.status === 401) {
          router.replace('/employer/login');
          return;
        }
        setError(reason instanceof Error ? reason.message : 'Unable to load this employer workspace.');
      }).finally(() => { if (active) setLoadingWorkspace(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [organizationId, router]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoadingList(true);
      const query = new URLSearchParams({ page: String(page), pageSize: '50' });
      if (statusFilter) query.set('status', statusFilter);
      if (jobFilter) query.set('jobId', jobFilter);
      if (search) query.set('q', search);
      void employerApi.get<ApplicationListResponse>(
        `/api/v1/employer/organizations/${organizationId}/applications?${query.toString()}`,
      ).then((response) => {
        if (!active) return;
        setApplications(response.data);
        setTotal(response.meta.total);
        setTotalPages(response.meta.totalPages);
        if (selectedIdRef.current && !response.data.some((application) => application.id === selectedIdRef.current)) {
          selectedIdRef.current = '';
          setSelectedId('');
          setDetail(null);
        }
      }).catch((reason: unknown) => {
        if (!active) return;
        if (reason instanceof EmployerApiError && reason.status === 401) {
          router.replace('/employer/login');
          return;
        }
        setError(reason instanceof Error ? reason.message : 'Unable to load applications.');
      }).finally(() => { if (active) setLoadingList(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [organizationId, page, statusFilter, jobFilter, search, router, listRefreshToken]);

  async function openApplication(applicationId: string) {
    selectedIdRef.current = applicationId;
    setSelectedId(applicationId);
    setDetail(null);
    setTargetStatus('');
    setNoteDraft('');
    setLoadingDetail(true);
    setError('');
    try {
      const response = await employerApi.get<{ data: EmployerApplicationDetail }>(
        `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}`,
      );
      setDetail(response.data);
    } catch (reason) {
      if (reason instanceof EmployerApiError && reason.status === 401) {
        router.replace('/employer/login');
        return;
      }
      setError(reason instanceof Error ? reason.message : 'Unable to load this application.');
    } finally {
      setLoadingDetail(false);
    }
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  async function updateStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !targetStatus) return;
    setSavingStatus(true);
    setError('');
    setSuccess('');
    try {
      await employerApi.patch<{ data: EmployerApplication }>(
        `/api/v1/employer/organizations/${organizationId}/applications/${detail.id}/status`,
        { status: targetStatus, ...(explanation.trim() ? { explanation: explanation.trim() } : {}) },
      );
      setExplanation('');
      setTargetStatus('');
      setSuccess('Application status updated. The candidate has been notified through the application notification system.');
      setListRefreshToken((current) => current + 1);
      await openApplication(detail.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update the application status.');
    } finally {
      setSavingStatus(false);
    }
  }

  async function refreshInterviewApplication(message: string) {
    if (!detail) return;
    const applicationId = detail.id;
    setError('');
    setSuccess(message);
    setListRefreshToken((current) => current + 1);
    await openApplication(applicationId);
  }

  async function addApplicationNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !noteDraft.trim()) return;
    const applicationId = detail.id;
    setSavingNote(true);
    setError('');
    setSuccess('');
    try {
      await employerApi.post<{ data: EmployerApplicationNote }>(
        `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}/notes`,
        { content: noteDraft.trim() },
      );
      setNoteDraft('');
      await openApplication(applicationId);
      setSuccess('Internal note added for your hiring team.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to add this hiring team note.');
    } finally {
      setSavingNote(false);
    }
  }

  async function scheduleInterview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    setSavingInterview(true);
    setError('');
    setSuccess('');
    try {
      await employerApi.post<{ data: EmployerInterview }>(
        `/api/v1/employer/organizations/${organizationId}/applications/${detail.id}/interviews`,
        {
          ...newInterviewDraft,
          startsAt: dateTimeInputToUtc(newInterviewDraft.startsAt, newInterviewDraft.timezone),
          location: newInterviewDraft.location.trim() || null,
          meetingUrl: newInterviewDraft.meetingUrl.trim() || null,
          instructions: newInterviewDraft.instructions.trim() || null,
        },
      );
      setNewInterviewDraft((current) => ({ ...current, title: '', startsAt: '', location: '', meetingUrl: '', instructions: '' }));
      await refreshInterviewApplication('Interview scheduled; candidate notification recorded.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to schedule this interview.');
    } finally {
      setSavingInterview(false);
    }
  }

  async function cancelInterview(interview: EmployerInterview) {
    if (!detail) return;
    setCancellingInterviewId(interview.id);
    setError('');
    setSuccess('');
    try {
      await employerApi.patch(
        `/api/v1/employer/organizations/${organizationId}/applications/${detail.id}/interviews/${interview.id}`,
        { status: 'CANCELLED' },
      );
      await refreshInterviewApplication('Interview cancelled; candidate notification recorded.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to cancel this interview.');
    } finally {
      setCancellingInterviewId('');
    }
  }

  if (loadingWorkspace) return <main className="flex min-h-[60vh] items-center justify-center"><Spinner size="lg" label="Loading applicant pipeline…" /></main>;

  return (
    <main className="mx-auto min-h-[60vh] max-w-6xl px-4 py-10 sm:px-6">
      <Link href="/employer" className="text-sm font-semibold text-brand hover:underline">← Employer workspace</Link>
      <header className="mt-4">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">Waliin Recruiter Pro</p>
        <h1 className="mt-1 text-2xl font-bold text-ink">Applicant pipeline</h1>
        <p className="mt-2 text-sm text-muted">{organization?.name ?? 'Employer organization'} · Direct applications to your organization’s vacancies.</p>
      </header>

      {error ? <p role="alert" className="mt-5 rounded-lg bg-danger-light p-3 text-sm text-danger">{error}</p> : null}
      {success ? <p role="status" className="mt-5 rounded-lg bg-success-light p-3 text-sm text-success-dark">{success}</p> : null}

      <section className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <form onSubmit={applySearch} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium text-ink sm:col-span-2">
            Search applicants
            <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} maxLength={150} placeholder="Name, vacancy, headline, or reference" className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm" />
          </label>
          <label className="text-sm font-medium text-ink">
            Status
            <select value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value); }} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm">
              <option value="">All statuses</option>
              {FILTER_STATUSES.map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-ink">
            Vacancy
            <select value={jobFilter} onChange={(event) => { setPage(1); setJobFilter(event.target.value); }} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm">
              <option value="">All vacancies</option>
              {jobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
            </select>
          </label>
          <div className="sm:col-span-2 lg:col-span-4"><Button type="submit" size="sm">Search</Button></div>
        </form>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="rounded-2xl border border-line bg-bg p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-ink">Applications</h2>
            <span className="text-sm text-muted">{total} total</span>
          </div>
          {loadingList ? <div className="flex justify-center py-10"><Spinner label="Loading applications…" /></div> : applications.length ? (
            <ul className="mt-3 divide-y divide-line">
              {applications.map((application) => (
                <li key={application.id}>
                  <button type="button" onClick={() => void openApplication(application.id)} aria-pressed={selectedId === application.id} className={`w-full rounded-lg px-3 py-3 text-left transition-colors ${selectedId === application.id ? 'bg-brand-light' : 'hover:bg-surface'}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-ink">{application.profile.user.name || 'Candidate'}</p>
                        <p className="mt-1 text-sm text-muted">{application.job.title}</p>
                        <p className="mt-1 text-xs text-muted">{application.profile.headline || application.profile.currentTitle || 'No headline'} · Applied {formatDate(application.submittedAt)}</p>
                      </div>
                      <Badge variant={STATUS_VARIANTS[application.status]}>{titleCase(application.status)}</Badge>
                    </div>
                    <p className="mt-2 text-xs text-muted">Reference {application.referenceNumber}</p>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 rounded-lg bg-surface p-4 text-sm text-muted">No direct applications match these filters.</p>}
          <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-sm">
            <Button type="button" size="sm" variant="outline" disabled={page <= 1 || loadingList} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
            <span className="text-muted">Page {page} of {totalPages}</span>
            <Button type="button" size="sm" variant="outline" disabled={page >= totalPages || loadingList} onClick={() => setPage((current) => current + 1)}>Next</Button>
          </div>
        </section>

        <section className="min-h-72 rounded-2xl border border-line bg-bg p-4 sm:p-5">
          <h2 className="text-lg font-semibold text-ink">Application review</h2>
          {loadingDetail ? <div className="flex justify-center py-10"><Spinner label="Loading application details…" /></div> : detail ? (
            <div className="mt-4 space-y-5">
              <header className="border-b border-line pb-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold text-ink">{detail.profile.user.name || 'Candidate'}</h3>
                    <p className="mt-1 text-sm text-muted">{detail.job.title} · {detail.referenceNumber}</p>
                  </div>
                  <Badge variant={STATUS_VARIANTS[detail.status]}>{titleCase(detail.status)}</Badge>
                </div>
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-muted">Email</dt><dd className="break-all font-medium text-ink">{detail.profile.user.email}</dd></div>
                  <div><dt className="text-muted">Submitted</dt><dd className="font-medium text-ink">{formatDate(detail.submittedAt)}</dd></div>
                  <div><dt className="text-muted">Headline</dt><dd className="font-medium text-ink">{detail.profile.headline || detail.profile.currentTitle || '—'}</dd></div>
                  <div><dt className="text-muted">Location / experience</dt><dd className="font-medium text-ink">{[detail.profile.location, detail.profile.yearsExperience != null ? `${detail.profile.yearsExperience} years` : null].filter(Boolean).join(' · ') || '—'}</dd></div>
                </dl>
              </header>

              {detail.coverMessage ? <section><h4 className="font-semibold text-ink">Cover message</h4><p className="mt-2 whitespace-pre-wrap text-sm text-muted">{detail.coverMessage}</p></section> : null}

              <section>
                <h4 className="font-semibold text-ink">Submitted documents</h4>
                {detail.documents.length ? <div className="mt-2 space-y-2">{detail.documents.map((document) => {
                  const snapshot = document.snapshot && typeof document.snapshot === 'object' ? document.snapshot as Record<string, unknown> : {};
                  const name = String(snapshot.name ?? snapshot.title ?? titleCase(document.documentType));
                  const content = snapshot.content ?? snapshot;
                  return <details key={document.id} className="rounded-lg border border-line p-3"><summary className="cursor-pointer text-sm font-semibold text-ink">{name} · {titleCase(document.documentType)}</summary><pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-3 text-xs text-muted">{JSON.stringify(content, null, 2)}</pre></details>;
                })}</div> : <p className="mt-2 text-sm text-muted">No document snapshots were attached.</p>}
              </section>

              <section className="rounded-xl border border-line bg-surface p-4">
                <h4 className="font-semibold text-ink">Interviews</h4>
                <p className="mt-1 text-xs text-muted">Interview details are shared with the candidate through their application workspace.</p>
                {detail.interviews.length ? <ul className="mt-3 space-y-3">{detail.interviews.map((interview) => (
                  <li key={interview.id} className="rounded-lg border border-line bg-bg p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-ink">{interview.title}</p>
                        <p className="mt-1 text-sm text-muted">{titleCase(interview.type)} · {formatInterviewDate(interview.startsAt, interview.timezone)} ({interview.timezone})</p>
                      </div>
                      <Badge variant={interview.status === 'CANCELLED' ? 'danger' : interview.status === 'COMPLETED' ? 'info' : 'warning'}>{titleCase(interview.status)}</Badge>
                    </div>
                    {interview.location ? <p className="mt-2 text-sm text-muted">Location: {interview.location}</p> : null}
                    {interview.meetingUrl ? <p className="mt-2 break-all text-sm"><a href={interview.meetingUrl} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">Open meeting link</a></p> : null}
                    {interview.instructions ? <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{interview.instructions}</p> : null}
                    <EmployerInterviewEditor
                      key={interview.updatedAt}
                      organizationId={organizationId}
                      applicationId={detail.id}
                      interview={interview}
                      onSaved={() => refreshInterviewApplication('Interview details updated; candidate notification recorded.')}
                      onError={setError}
                    />
                    {!['CANCELLED', 'COMPLETED'].includes(interview.status) ? <Button type="button" size="sm" variant="outline" loading={cancellingInterviewId === interview.id} disabled={Boolean(cancellingInterviewId)} onClick={() => void cancelInterview(interview)} className="mt-3">Cancel interview</Button> : null}
                  </li>
                ))}</ul> : <p className="mt-2 text-sm text-muted">No interviews have been scheduled.</p>}
                {detail.status === 'INTERVIEW_SCHEDULED' || detail.allowedNextStatuses.includes('INTERVIEW_SCHEDULED') ? <form onSubmit={(event) => void scheduleInterview(event)} className="mt-4 space-y-3 border-t border-line pt-4">
                  <h5 className="text-sm font-semibold text-ink">Schedule an interview</h5>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-medium text-muted">Title<input required maxLength={200} value={newInterviewDraft.title} onChange={(event) => setNewInterviewDraft((current) => ({ ...current, title: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
                    <label className="text-xs font-medium text-muted">Type<select value={newInterviewDraft.type} onChange={(event) => setNewInterviewDraft((current) => ({ ...current, type: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">{INTERVIEW_TYPES.map((type) => <option key={type} value={type}>{titleCase(type)}</option>)}</select></label>
                    <label className="text-xs font-medium text-muted">Date and time ({newInterviewDraft.timezone})<input type="datetime-local" required value={newInterviewDraft.startsAt} onChange={(event) => setNewInterviewDraft((current) => ({ ...current, startsAt: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
                    <label className="text-xs font-medium text-muted">Time zone<input required maxLength={100} value={newInterviewDraft.timezone} onChange={(event) => setNewInterviewDraft((current) => ({ ...current, timezone: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
                    <label className="text-xs font-medium text-muted">Location<input maxLength={500} value={newInterviewDraft.location} onChange={(event) => setNewInterviewDraft((current) => ({ ...current, location: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
                    <label className="text-xs font-medium text-muted">Meeting URL<input type="url" maxLength={2000} value={newInterviewDraft.meetingUrl} onChange={(event) => setNewInterviewDraft((current) => ({ ...current, meetingUrl: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
                  </div>
                  <label className="block text-xs font-medium text-muted">Instructions<textarea maxLength={4000} rows={2} value={newInterviewDraft.instructions} onChange={(event) => setNewInterviewDraft((current) => ({ ...current, instructions: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
                  <Button type="submit" size="sm" loading={savingInterview}>Schedule interview</Button>
                </form> : <p className="mt-3 text-sm text-muted">Interviews cannot be scheduled at this application stage.</p>}
              </section>

              <section className="rounded-xl border border-line bg-surface p-4">
                <h4 className="font-semibold text-ink">Hiring team notes</h4>
                <p className="mt-1 text-xs text-muted">Shared with active members of this organization only; candidates cannot see these notes.</p>
                {detail.notes.length ? <ul className="mt-3 space-y-3">{detail.notes.map((note) => (
                  <li key={note.id} className="rounded-lg border border-line bg-bg p-3">
                    <p className="whitespace-pre-wrap break-words text-sm text-ink">{note.content}</p>
                    <p className="mt-2 text-xs text-muted">{note.author.name || 'Hiring team member'} · {formatDate(note.createdAt)}</p>
                  </li>
                ))}</ul> : <p className="mt-3 text-sm text-muted">No internal notes yet.</p>}
                <form onSubmit={(event) => void addApplicationNote(event)} className="mt-4 space-y-3 border-t border-line pt-4">
                  <label className="block text-sm font-medium text-ink">Add a note for your hiring team
                    <textarea required maxLength={4000} rows={3} value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm" />
                  </label>
                  <Button type="submit" size="sm" loading={savingNote} disabled={!noteDraft.trim()}>Add internal note</Button>
                </form>
              </section>

              <section>
                <h4 className="font-semibold text-ink">Status history</h4>
                <ol className="mt-2 space-y-3 border-l-2 border-line pl-4">{detail.statusHistory.map((item) => <li key={item.id} className="relative"><span className="absolute -left-[1.38rem] top-1 h-2 w-2 rounded-full bg-brand" /><p className="text-sm font-semibold text-ink">{titleCase(item.newStatus)}</p><p className="text-xs text-muted">{formatDate(item.createdAt)}{item.actor?.name ? ` · ${item.actor.name}` : ''}{item.explanation ? ` · ${item.explanation}` : ''}</p></li>)}</ol>
              </section>

              {detail.allowedNextStatuses.length ? <form onSubmit={(event) => void updateStatus(event)} className="rounded-xl border border-line bg-surface p-4">
                <h4 className="font-semibold text-ink">Update candidate status</h4>
                <label className="mt-3 block text-sm font-medium text-ink">Next stage
                  <select required value={targetStatus} onChange={(event) => setTargetStatus(event.target.value as ApplicationStatus | '')} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm">
                    <option value="">Choose a permitted next stage</option>
                    {detail.allowedNextStatuses.map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}
                  </select>
                </label>
                <label className="mt-3 block text-sm font-medium text-ink">Optional note for the status history
                  <textarea value={explanation} onChange={(event) => setExplanation(event.target.value)} maxLength={2000} rows={2} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm" />
                </label>
                <Button type="submit" size="sm" loading={savingStatus} disabled={!targetStatus} className="mt-3">Save status</Button>
              </form> : <p className="rounded-lg bg-surface p-3 text-sm text-muted">This application is in a terminal state and has no further status transitions.</p>}
            </div>
          ) : <p className="mt-3 text-sm text-muted">Select an application to review its candidate profile, submitted documents, and status history.</p>}
        </section>
      </div>
    </main>
  );
}
const INTERVIEW_TYPES = ['PHONE', 'VIDEO', 'IN_PERSON', 'PANEL', 'OTHER'];
const INTERVIEW_STATUSES = ['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED'];

function formatInterviewDate(value: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(new Date(value));
  } catch {
    return formatDate(value);
  }
}

function EmployerInterviewEditor({ organizationId, applicationId, interview, onSaved, onError }: {
  organizationId: string;
  applicationId: string;
  interview: EmployerInterview;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(() => ({
    title: interview.title,
    type: interview.type,
    startsAt: dateTimeInputInZone(interview.startsAt, interview.timezone),
    timezone: interview.timezone,
    location: interview.location ?? '',
    meetingUrl: interview.meetingUrl ?? '',
    instructions: interview.instructions ?? '',
    status: interview.status,
  }));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const originalLocal = dateTimeInputInZone(interview.startsAt, interview.timezone);
      const changedTime = draft.startsAt !== originalLocal || draft.timezone !== interview.timezone;
      const status = changedTime && draft.status === interview.status && ['SCHEDULED', 'CONFIRMED'].includes(interview.status) ? 'RESCHEDULED' : draft.status;
      await employerApi.patch(
        `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}/interviews/${interview.id}`,
        {
          ...draft,
          status,
          startsAt: dateTimeInputToUtc(draft.startsAt, draft.timezone),
          location: draft.location.trim() || null,
          meetingUrl: draft.meetingUrl.trim() || null,
          instructions: draft.instructions.trim() || null,
        },
      );
      await onSaved();
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : 'Unable to update this interview.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="mt-3 border-t border-line pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand">Edit / reschedule interview</summary>
      <form onSubmit={(event) => void save(event)} className="mt-3 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-muted">Title<input required maxLength={200} value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Type<select value={draft.type} onChange={(event) => setDraft((current) => ({ ...current, type: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">{INTERVIEW_TYPES.map((type) => <option key={type} value={type}>{titleCase(type)}</option>)}</select></label>
          <label className="text-xs font-medium text-muted">Date and time ({draft.timezone})<input type="datetime-local" required value={draft.startsAt} onChange={(event) => setDraft((current) => ({ ...current, startsAt: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Time zone<input required maxLength={100} value={draft.timezone} onChange={(event) => setDraft((current) => ({ ...current, timezone: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Location<input maxLength={500} value={draft.location} onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Meeting URL<input type="url" maxLength={2000} value={draft.meetingUrl} onChange={(event) => setDraft((current) => ({ ...current, meetingUrl: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Interview status<select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">{INTERVIEW_STATUSES.map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}</select></label>
        </div>
        <label className="block text-xs font-medium text-muted">Instructions<textarea maxLength={4000} rows={2} value={draft.instructions} onChange={(event) => setDraft((current) => ({ ...current, instructions: event.target.value }))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
        <Button type="submit" size="sm" loading={saving}>Save interview changes</Button>
      </form>
    </details>
  );
}
