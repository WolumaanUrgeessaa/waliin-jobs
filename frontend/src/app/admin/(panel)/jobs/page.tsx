'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminApi }       from '@/lib/adminApi';
import { toast }          from '@/lib/toast';
import { Button }         from '@/components/ui/Button';
import { Input }          from '@/components/ui/Input';
import { Select }         from '@/components/ui/Select';
import { Spinner }        from '@/components/ui/Spinner';
import { ConfirmDialog }  from '@/components/ui/ConfirmDialog';
import { Badge }          from '@/components/ui/Badge';

interface AdminJob {
  id:           string;
  slug:         string;
  title:        string;
  employerName: string | null;
  region:       string | null;
  reviewStatus: string;
  status:       string;
  updatedAt:    string;
  source:       { id: string; name: string };
}

interface JobsResponse {
  data: AdminJob[];
  meta: { total: number; page: number; pageSize: number };
}

interface BulkResponse {
  data: {
    requested: number;
    approved?: number;
    rejected?: number;
    skipped:   number;
    results:   Array<{ id: string; result: string; reason?: string }>;
  };
}

const REVIEW_OPTIONS  = ['', 'PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'] as const;
const STATUS_OPTIONS  = ['', 'ACTIVE', 'EXPIRED', 'ARCHIVED', 'REMOVED', 'NEEDS_RECHECK'] as const;

const REVIEW_BADGE: Record<string, 'warning' | 'success' | 'danger' | 'info' | 'muted'> = {
  PENDING:  'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  FLAGGED:  'info',
};

type DialogState =
  | { kind: 'bulk'; action: 'approve' | 'reject'; ids: string[] }
  | null;

export default function AdminJobsPage() {
  const [reviewStatus, setReviewStatus] = useState('PENDING');
  const [status,       setStatus]       = useState('');
  const [q,            setQ]            = useState('');
  const [page,         setPage]         = useState(1);
  const [result,       setResult]       = useState<JobsResponse | null>(null);
  const [loading,      setLoading]      = useState(false);
  const [busyId,       setBusyId]       = useState<string | null>(null);
  const [selected,     setSelected]     = useState<Set<string>>(new Set());
  const [bulkBusy,     setBulkBusy]     = useState(false);
  const [dialog,       setDialog]       = useState<DialogState>(null);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (reviewStatus) params.set('reviewStatus', reviewStatus);
    if (status)       params.set('status', status);
    if (q)            params.set('q', q);
    params.set('page',     String(page));
    params.set('pageSize', '20');
    adminApi
      .get<JobsResponse>(`/api/v1/admin/jobs?${params.toString()}`)
      .then((r) => { setResult(r); setLoading(false); })
      .catch((err: unknown) => {
        toast.error('Failed to load jobs', err instanceof Error ? err.message : undefined);
        setLoading(false);
      });
  }, [reviewStatus, status, q, page]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [load]);

  async function act(id: string, action: 'approve' | 'reject') {
    setBusyId(id);
    try {
      await adminApi.post(
        `/api/v1/admin/jobs/${id}/${action}`,
        action === 'reject' ? { reason: 'Rejected from admin UI' } : {},
      );
      toast.success(`Job ${action === 'approve' ? 'approved' : 'rejected'}`);
      setSelected(new Set());
      load();
    } catch (err) {
      toast.error(`Action failed`, err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  const pageIds    = result?.data.map((j) => j.id) ?? [];
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  async function executeBulk(action: 'approve' | 'reject') {
    if (!dialog || dialog.kind !== 'bulk') return;
    const { ids } = dialog;
    setBulkBusy(true);
    setDialog(null);
    let approved = 0, rejected = 0, skipped = 0;
    try {
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const res = await adminApi.post<BulkResponse>(`/api/v1/admin/jobs/bulk-${action}`, { ids: chunk });
        approved += res.data.approved ?? 0;
        rejected += res.data.rejected ?? 0;
        skipped  += res.data.skipped;
      }
      const done = action === 'approve' ? approved : rejected;
      toast.success(
        `Bulk ${action} complete`,
        `${done} ${action === 'approve' ? 'approved' : 'rejected'}, ${skipped} skipped.`,
      );
      setSelected(new Set());
      load();
    } catch (err) {
      toast.error('Bulk action failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  const totalPages = result ? Math.max(1, Math.ceil(result.meta.total / result.meta.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-xl font-bold text-ink">Job moderation</h1>

      {/* Filters */}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => { e.preventDefault(); setSelected(new Set()); setPage(1); load(); }}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="review" className="text-xs font-medium text-muted">Review status</label>
          <Select
            id="review"
            value={reviewStatus}
            onChange={(e) => { setSelected(new Set()); setReviewStatus(e.target.value); setPage(1); }}
            className="w-36"
          >
            {REVIEW_OPTIONS.map((o) => <option key={o} value={o}>{o || 'All'}</option>)}
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="status" className="text-xs font-medium text-muted">Status</label>
          <Select
            id="status"
            value={status}
            onChange={(e) => { setSelected(new Set()); setStatus(e.target.value); setPage(1); }}
            className="w-36"
          >
            {STATUS_OPTIONS.map((o) => <option key={o} value={o}>{o || 'All'}</option>)}
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="q" className="text-xs font-medium text-muted">Title contains</label>
          <Input id="q" value={q} onChange={(e) => setQ(e.target.value)} className="w-44" />
        </div>

        <Button type="submit" size="sm">Search</Button>
      </form>

      {/* Bulk actions */}
      {result && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">{result.meta.total} jobs · {selected.size} selected</span>
          <Button
            size="sm"
            variant="primary"
            disabled={selected.size === 0 || bulkBusy}
            onClick={() => setDialog({ kind: 'bulk', action: 'approve', ids: [...selected] })}
          >
            Bulk approve
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={selected.size === 0 || bulkBusy}
            onClick={() => setDialog({ kind: 'bulk', action: 'reject', ids: [...selected] })}
          >
            Bulk reject
          </Button>
          {selected.size > 0 && (
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="text-xs font-semibold text-brand hover:underline"
            >
              Clear selection
            </button>
          )}
          {bulkBusy && <Spinner size="sm" label="Processing…" />}
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="flex items-center gap-3 py-8 text-sm text-muted">
          <Spinner size="sm" label="" /> Loading jobs…
        </div>
      ) : result && result.data.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-xs uppercase text-muted">
                <th className="px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    disabled={pageIds.length === 0}
                    aria-label="Select all jobs on this page"
                    className="align-middle"
                  />
                </th>
                <th className="px-3 py-2.5">Title</th>
                <th className="px-3 py-2.5">Employer</th>
                <th className="px-3 py-2.5">Source</th>
                <th className="px-3 py-2.5">Review</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((job) => (
                <tr key={job.id} className="border-b border-line last:border-0 align-top hover:bg-surface/50">
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={selected.has(job.id)}
                      onChange={() => toggleOne(job.id)}
                      aria-label={`Select ${job.title}`}
                      className="align-middle"
                    />
                  </td>
                  <td className="max-w-xs px-3 py-2.5">
                    <Link href={`/admin/jobs/${job.id}`} className="font-medium text-brand hover:underline">
                      {job.title}
                    </Link>
                    {job.region && <p className="text-xs text-muted">{job.region}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-muted">{job.employerName ?? '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-muted">{job.source.name}</td>
                  <td className="px-3 py-2.5">
                    <Badge variant={REVIEW_BADGE[job.reviewStatus] ?? 'muted'}>
                      {job.reviewStatus}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted">{job.status}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex gap-3">
                      {job.reviewStatus !== 'APPROVED' && (
                        <button
                          type="button"
                          disabled={busyId === job.id}
                          onClick={() => void act(job.id, 'approve')}
                          className="text-xs font-semibold text-success hover:underline disabled:opacity-50"
                        >
                          Approve
                        </button>
                      )}
                      {job.reviewStatus !== 'REJECTED' && (
                        <button
                          type="button"
                          disabled={busyId === job.id}
                          onClick={() => void act(job.id, 'reject')}
                          className="text-xs font-semibold text-danger hover:underline disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                      <Link href={`/admin/jobs/${job.id}`} className="text-xs font-semibold text-brand hover:underline">
                        Edit
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-surface py-10 text-center text-sm text-muted">
          No jobs match the current filters.
        </div>
      )}

      {/* Pagination */}
      {result && (
        <div className="flex items-center gap-3 text-sm">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => { setSelected(new Set()); setPage((p) => p - 1); }}
          >
            ← Previous
          </Button>
          <span className="text-muted">Page {page} of {totalPages}</span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => { setSelected(new Set()); setPage((p) => p + 1); }}
          >
            Next →
          </Button>
        </div>
      )}

      {/* Confirm dialog — replaces window.confirm/prompt */}
      <ConfirmDialog
        open={dialog?.kind === 'bulk'}
        title={`Bulk ${dialog?.kind === 'bulk' ? dialog.action : ''} ${dialog?.kind === 'bulk' ? dialog.ids.length : 0} job(s)?`}
        description={
          dialog?.kind === 'bulk' && dialog.action === 'reject'
            ? 'Jobs will be marked as rejected and removed from the public listing.'
            : 'Jobs will be approved and published to the public listing.'
        }
        confirmLabel={dialog?.kind === 'bulk' ? (dialog.action === 'approve' ? 'Approve all' : 'Reject all') : 'Confirm'}
        variant={dialog?.kind === 'bulk' && dialog.action === 'reject' ? 'danger' : 'primary'}
        loading={bulkBusy}
        onConfirm={() => dialog?.kind === 'bulk' ? void executeBulk(dialog.action) : undefined}
        onCancel={() => setDialog(null)}
      />
    </div>
  );
}
