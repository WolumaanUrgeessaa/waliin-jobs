'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';
import { toast } from '@/lib/toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';

const statuses = ['', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'] as const;

type Application = {
  id: string;
  referenceNumber: string;
  applicationType: 'DIRECT' | 'EXTERNAL';
  submissionMethod: string;
  status: string;
  submittedAt: string | null;
  externalSubmittedAt: string | null;
  updatedAt: string;
  job: { id: string; slug: string; title: string; employerName: string | null };
  profile: { id: string; user: { id: string; name: string | null; email: string } };
};

type Response = { data: Application[]; meta: { total: number; page: number; pageSize: number; totalPages: number } };

function label(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, (letter) => letter.toUpperCase());
}

function date(value: string | null) {
  return value ? new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value)) : '—';
}

export default function AdminApplicationsPage() {
  const [status, setStatus] = useState('SUBMITTED');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Response | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (status) params.set('status', status);
      if (q.trim()) params.set('q', q.trim());
      setResult(await adminApi.get<Response>(`/api/v1/admin/applications?${params.toString()}`));
    } catch (error) {
      toast.error('Applications could not be loaded', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, q, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function updateStatus(application: Application, nextStatus: string) {
    if (!nextStatus || nextStatus === application.status) return;
    setBusyId(application.id);
    try {
      const response = await adminApi.patch<{ data: Application }>(`/api/v1/admin/applications/${application.id}/status`, { status: nextStatus, explanation: `Status updated from the administrator application workspace.` });
      setResult((current) => current ? { ...current, data: current.data.map((item) => item.id === application.id ? response.data : item) } : current);
      toast.success('Application status updated');
    } catch (error) {
      toast.error('Status update failed', error instanceof Error ? error.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-xl font-bold text-ink">Applications</h1>
        <p className="mt-1 text-sm text-muted">Review candidate applications and maintain recruitment status history.</p>
      </header>

      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); setPage(1); void load(); }}>
        <div className="flex flex-col gap-1">
          <label htmlFor="application-status" className="text-xs font-medium text-muted">Status</label>
          <Select id="application-status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="w-48">
            {statuses.map((item) => <option key={item} value={item}>{item ? label(item) : 'All statuses'}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="application-search" className="text-xs font-medium text-muted">Reference, vacancy, or email</label>
          <Input id="application-search" value={q} onChange={(event) => setQ(event.target.value)} className="w-64" />
        </div>
        <Button type="submit" size="sm">Search</Button>
      </form>

      {loading ? <div className="flex items-center gap-3 py-8 text-sm text-muted"><Spinner size="sm" label="" /> Loading applications…</div> : null}
      {!loading && result?.data.length === 0 ? <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">No applications match the selected filters.</p> : null}
      {!loading && result && result.data.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-line bg-surface text-xs uppercase text-muted"><th className="px-3 py-2.5">Reference</th><th className="px-3 py-2.5">Candidate</th><th className="px-3 py-2.5">Vacancy</th><th className="px-3 py-2.5">Type</th><th className="px-3 py-2.5">Submitted</th><th className="px-3 py-2.5">Status</th></tr></thead>
            <tbody>
              {result.data.map((application) => <tr key={application.id} className="border-b border-line last:border-0">
                <td className="px-3 py-3 font-mono text-xs text-ink"><Link href={`/admin/applications/${application.id}`} className="text-brand hover:underline">{application.referenceNumber}</Link></td>
                <td className="px-3 py-3"><div className="font-medium text-ink">{application.profile.user.name ?? 'Unnamed candidate'}</div><div className="text-xs text-muted">{application.profile.user.email}</div></td>
                <td className="px-3 py-3"><div className="font-medium text-ink">{application.job.title}</div><div className="text-xs text-muted">{application.job.employerName ?? 'Employer not specified'}</div></td>
                <td className="px-3 py-3 text-xs text-muted">{application.applicationType === 'DIRECT' ? 'Direct' : 'External'}</td>
                <td className="px-3 py-3 text-xs text-muted">{date(application.externalSubmittedAt ?? application.submittedAt)}</td>
                <td className="px-3 py-3"><Select aria-label={`Status for ${application.referenceNumber}`} value={application.status} disabled={busyId === application.id} onChange={(event) => void updateStatus(application, event.target.value)} className="min-w-44">{statuses.filter(Boolean).map((item) => <option key={item} value={item}>{label(item)}</option>)}</Select></td>
              </tr>)}
            </tbody>
          </table>
        </div>
      ) : null}

      {result && result.meta.totalPages > 1 ? <div className="flex items-center justify-between text-sm"><Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</Button><span className="text-muted">Page {page} of {result.meta.totalPages}</span><Button type="button" variant="outline" size="sm" disabled={page >= result.meta.totalPages} onClick={() => setPage((current) => current + 1)}>Next</Button></div> : null}
    </div>
  );
}
