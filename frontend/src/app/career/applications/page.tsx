'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { toast } from '@/lib/toast';

type Application = {
  id: string;
  referenceNumber: string;
  applicationType: 'DIRECT' | 'EXTERNAL';
  submissionMethod: string;
  status: string;
  externalDestination: string | null;
  submittedAt: string | null;
  externalSubmittedAt: string | null;
  withdrawnAt: string | null;
  noResponse?: boolean;
  job: {
    id: string;
    slug: string;
    title: string;
    employerName: string | null;
    applyUrl: string | null;
    applicationEmail: string | null;
    deadlineAt: string | null;
  };
};

type ApplicationResponse = {
  data: Application[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
};

const statuses = ['', 'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'];

function formatDate(value: string | null): string {
  if (!value) return 'Not submitted';
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value));
}

function statusLabel(value: string): string {
  return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, (letter) => letter.toUpperCase());
}

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState<'recent' | 'oldest'>('recent');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (type) params.set('type', type);
      if (search) params.set('q', search);
      if (dateFrom) params.set('dateFrom', new Date(`${dateFrom}T00:00:00`).toISOString());
      if (dateTo) params.set('dateTo', new Date(`${dateTo}T23:59:59.999`).toISOString());
      params.set('sort', sort);
      params.set('page', String(page));
      params.set('pageSize', '20');
      const [listResult, statsResult] = await Promise.all([
        candidateApi.get<ApplicationResponse>(`/applications${params.toString() ? `?${params.toString()}` : ''}`),
        candidateApi.get<{ data: Record<string, number> }>('/applications/stats'),
      ]);
      setApplications(listResult.data);
      setTotalPages(listResult.meta.totalPages);
      setStats(statsResult.data);
    } catch (error) {
      toast.error('Applications could not be loaded', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [status, type, search, dateFrom, dateTo, sort, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadApplications(), 0);
    return () => window.clearTimeout(timer);
  }, [loadApplications]);

  async function withdraw(application: Application) {
    if (!window.confirm(`Withdraw your application for ${application.job.title}?`)) return;
    setBusyId(application.id);
    try {
      const result = await candidateApi.post<{ data: Application }>(`/applications/${application.id}/withdraw`);
      setApplications((current) => current.map((item) => item.id === application.id ? result.data : item));
      toast.success('Application withdrawn');
    } catch (error) {
      toast.error('Application could not be withdrawn', error instanceof Error ? error.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <Link href="/career" className="text-sm font-semibold text-brand hover:underline">← Career workspace</Link>
          <h1 className="mt-3 text-2xl font-bold text-ink">My Applications</h1>
          <p className="mt-1 text-sm text-muted">Track applications submitted through Waliin Jobs and external application destinations.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/career/analytics" className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-surface">Application insights</Link>
          <Link href="/career/notifications" className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-surface">Notifications</Link>
          <Link href="/jobs" className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">Browse vacancies</Link>
        </div>
      </header>

      {/* Summary statistics */}
      {!loading && stats.total > 0 ? (
        <section aria-label="Application summary" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {([
            ['total', 'Total', 'text-ink'],
            ['SUBMITTED', 'Submitted', 'text-brand'],
            ['UNDER_REVIEW', 'Under review', 'text-info'],
            ['SHORTLISTED', 'Shortlisted', 'text-success'],
            ['INTERVIEW_SCHEDULED', 'Interviews', 'text-warning'],
            ['OFFERED', 'Offers', 'text-accent'],
            ['HIRED', 'Hired', 'text-success'],
            ['REJECTED', 'Rejected', 'text-danger'],
            ['WITHDRAWN', 'Withdrawn', 'text-muted'],
          ] as [string, string, string][]).map(([key, label, color]) => {
            const value = stats[key] ?? 0;
            if (value === 0 && key !== 'total') return null;
            return (
              <div key={key} className="rounded-xl border border-line bg-bg p-3 text-center">
                <p className={`text-2xl font-bold ${color}`}>{value}</p>
                <p className="mt-0.5 text-xs text-muted">{label}</p>
              </div>
            );
          })}
        </section>
      ) : null}

      <form aria-label="Application filters" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchDraft.trim()); }} className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm text-muted">
          Search applications
          <input value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Job, employer, or reference" className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          Status
          <select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">
            {statuses.map((item) => <option key={item} value={item}>{item ? statusLabel(item) : 'All statuses'}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          Type
          <select value={type} onChange={(event) => { setPage(1); setType(event.target.value); }} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink">
            <option value="">All types</option>
            <option value="DIRECT">Direct</option>
            <option value="EXTERNAL">External</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">Submitted from<input type="date" value={dateFrom} onChange={(event) => { setPage(1); setDateFrom(event.target.value); }} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
        <label className="flex flex-col gap-1 text-sm text-muted">Submitted to<input type="date" value={dateTo} onChange={(event) => { setPage(1); setDateTo(event.target.value); }} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink" /></label>
        <label className="flex items-center gap-2 text-sm text-muted">Sort
          <select value={sort} onChange={(event) => { setPage(1); setSort(event.target.value as 'recent' | 'oldest'); }} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink"><option value="recent">Newest first</option><option value="oldest">Oldest first</option></select>
        </label>
        <Button type="submit" size="sm">Search</Button>
      </form>

      {loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" label="Loading applications…" /></div>
      ) : applications.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
          <h2 className="text-lg font-semibold text-ink">No applications found</h2>
          <p className="mt-2 text-sm text-muted">Applications you submit or explicitly record will appear here with a tracking reference.</p>
          <Link href="/jobs" className="mt-5 inline-flex rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">Find a vacancy</Link>
        </section>
      ) : (
        <section className="mt-6 space-y-4" aria-label="Applications list">
          {applications.map((application) => {
            const canWithdraw = !['WITHDRAWN', 'REJECTED', 'HIRED'].includes(application.status);
            return (
              <article key={application.id} className="rounded-2xl border border-line bg-bg p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <Link href={`/jobs/${application.job.slug}`} className="text-lg font-bold text-ink hover:text-brand">{application.job.title}</Link>
                    <p className="mt-1 text-sm text-muted">{application.job.employerName ?? 'Employer not specified'}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-brand-light px-3 py-1 text-xs font-semibold text-brand">{statusLabel(application.status)}</span>
                    {application.noResponse ? <span className="rounded-full bg-warning/10 px-3 py-1 text-xs font-semibold text-warning">No response · 30+ days</span> : null}
                  </div>
                </div>
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                  <div><dt className="text-muted">Reference</dt><dd className="font-semibold text-ink"><Link href={`/career/applications/${application.id}`} className="text-brand hover:underline">{application.referenceNumber} · Details</Link></dd></div>
                  <div><dt className="text-muted">Application type</dt><dd className="font-semibold text-ink">{application.applicationType === 'DIRECT' ? 'Direct through Waliin Jobs' : 'External tracking'}</dd></div>
                  <div><dt className="text-muted">Submitted</dt><dd className="font-semibold text-ink">{formatDate(application.externalSubmittedAt ?? application.submittedAt)}</dd></div>
                </dl>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {application.externalDestination && application.applicationType === 'EXTERNAL' ? (
                    <a href={application.externalDestination} target="_blank" rel="noopener noreferrer external" className="text-sm font-semibold text-brand hover:underline">Open application destination ↗</a>
                  ) : null}
                  {canWithdraw ? <Button type="button" variant="outline" size="sm" loading={busyId === application.id} onClick={() => void withdraw(application)}>Withdraw</Button> : null}
                </div>
              </article>
            );
          })}
        </section>
      )}
      {!loading && applications.length > 0 ? (
        <nav aria-label="Application pages" className="mt-6 flex items-center justify-center gap-4">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</Button>
          <span className="text-sm text-muted">Page {page} of {totalPages}</span>
          <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>Next</Button>
        </nav>
      ) : null}
    </main>
  );
}
