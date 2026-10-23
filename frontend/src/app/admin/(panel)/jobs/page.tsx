'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminApi } from '@/lib/adminApi';

interface AdminJob {
  id: string;
  slug: string;
  title: string;
  employerName: string | null;
  region: string | null;
  reviewStatus: string;
  status: string;
  updatedAt: string;
  source: { id: string; name: string };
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
    skipped: number;
    results: Array<{ id: string; result: string; reason?: string }>;
  };
}

const REVIEW_OPTIONS = ['', 'PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'] as const;
const STATUS_OPTIONS = ['', 'ACTIVE', 'EXPIRED', 'ARCHIVED', 'REMOVED', 'NEEDS_RECHECK'] as const;

export default function AdminJobsPage() {
  const [reviewStatus, setReviewStatus] = useState('PENDING');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<JobsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (reviewStatus) params.set('reviewStatus', reviewStatus);
    if (status) params.set('status', status);
    if (q) params.set('q', q);
    params.set('page', String(page));
    params.set('pageSize', '20');
    adminApi
      .get<JobsResponse>(`/api/v1/admin/jobs?${params.toString()}`)
      .then((r) => {
        setResult(r);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, [reviewStatus, status, q, page]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(id: string, action: 'approve' | 'reject') {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await adminApi.post(`/api/v1/admin/jobs/${id}/${action}`, action === 'reject' ? { reason: 'Rejected from admin UI' } : {});
      setSelected(new Set());
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  }

  const pageIds = result ? result.data.map((j) => j.id) : [];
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

  async function bulkAction(kind: 'approve' | 'reject') {
    const ids = [...selected];
    if (ids.length === 0 || bulkBusy) return;
    const verb = kind === 'approve' ? 'Approve' : 'Reject';
    if (!window.confirm(`${verb} ${ids.length} selected job(s)?`)) return;
    let reason: string | undefined;
    if (kind === 'reject') {
      const input = window.prompt('Rejection reason (optional):');
      if (input === null) return;
      reason = input.trim() || undefined;
    }
    setBulkBusy(true);
    setError(null);
    setNotice(null);
    let approved = 0;
    let rejected = 0;
    let skipped = 0;
    try {
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const res = await adminApi.post<BulkResponse>(`/api/v1/admin/jobs/bulk-${kind}`, {
          ids: chunk,
          ...(kind === 'reject' && reason ? { reason } : {}),
        });
        approved += res.data.approved ?? 0;
        rejected += res.data.rejected ?? 0;
        skipped += res.data.skipped;
      }
      const done = kind === 'approve' ? approved : rejected;
      setNotice(`Bulk ${kind}: ${done} ${kind === 'approve' ? 'approved' : 'rejected'}, ${skipped} skipped.`);
      setSelected(new Set());
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk action failed');
    } finally {
      setBulkBusy(false);
    }
  }

  const totalPages = result ? Math.max(1, Math.ceil(result.meta.total / result.meta.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Job moderation</h1>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setSelected(new Set());
          setPage(1);
          load();
        }}
      >
        <div>
          <label htmlFor="review" className="block text-xs font-medium text-muted">
            Review status
          </label>
          <select
            id="review"
            value={reviewStatus}
            onChange={(e) => {
              setSelected(new Set());
              setReviewStatus(e.target.value);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          >
            {REVIEW_OPTIONS.map((o) => (
              <option key={o} value={o}>
                {o || 'All'}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="status" className="block text-xs font-medium text-muted">
            Status
          </label>
          <select
            id="status"
            value={status}
            onChange={(e) => {
              setSelected(new Set());
              setStatus(e.target.value);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o} value={o}>
                {o || 'All'}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q" className="block text-xs font-medium text-muted">
            Title contains
          </label>
          <input
            id="q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
        <button type="submit" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand/90">
          Search
        </button>
      </form>

      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {notice ? <p className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">{notice}</p> : null}

      {result ? (
        <>
          <p className="text-sm text-muted">{result.meta.total} jobs match</p>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted">{selected.size} selected</span>
            <button
              type="button"
              disabled={bulkBusy || selected.size === 0}
              onClick={() => void bulkAction('approve')}
              className="rounded-md bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-40"
            >
              Bulk approve
            </button>
            <button
              type="button"
              disabled={bulkBusy || selected.size === 0}
              onClick={() => void bulkAction('reject')}
              className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
            >
              Bulk reject
            </button>
            {selected.size > 0 && !bulkBusy ? (
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="text-xs font-semibold text-brand hover:underline"
              >
                Clear selection
              </button>
            ) : null}
            {bulkBusy ? <span className="text-xs text-muted">Working…</span> : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-muted">
                <tr>
                  <th className="py-2 pr-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={pageIds.length === 0}
                      aria-label="Select all jobs on this page"
                      className="align-middle"
                    />
                  </th>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Employer</th>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 pr-3">Review</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {result.data.map((job) => (
                  <tr key={job.id} className="border-t border-slate-100 align-top">
                    <td className="py-3 pr-3">
                      <input
                        type="checkbox"
                        checked={selected.has(job.id)}
                        onChange={() => toggleOne(job.id)}
                        aria-label={`Select ${job.title}`}
                        className="align-middle"
                      />
                    </td>
                    <td className="max-w-xs py-2 pr-3">
                      <Link href={`/admin/jobs/${job.id}`} className="font-medium text-brand hover:underline">
                        {job.title}
                      </Link>
                      <p className="text-xs text-muted">{job.region ?? '—'}</p>
                    </td>
                    <td className="py-2 pr-3">{job.employerName ?? '—'}</td>
                    <td className="py-2 pr-3 text-xs">{job.source.name}</td>
                    <td className="py-2 pr-3">{job.reviewStatus}</td>
                    <td className="py-2 pr-3">{job.status}</td>
                    <td className="py-2">
                      <div className="flex gap-2">
                        {job.reviewStatus !== 'APPROVED' ? (
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => void act(job.id, 'approve')}
                            className="text-xs font-semibold text-green-700 hover:underline disabled:opacity-50"
                          >
                            Approve
                          </button>
                        ) : null}
                        {job.reviewStatus !== 'REJECTED' ? (
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => void act(job.id, 'reject')}
                            className="text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
                          >
                            Reject
                          </button>
                        ) : null}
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
          <div className="flex items-center gap-3 text-sm">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                setSelected(new Set());
                setPage((p) => p - 1);
              }}
              className="rounded-md border border-slate-300 px-2 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-muted">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => {
                setSelected(new Set());
                setPage((p) => p + 1);
              }}
              className="rounded-md border border-slate-300 px-2 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
