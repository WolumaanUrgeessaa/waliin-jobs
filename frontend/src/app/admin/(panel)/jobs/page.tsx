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

const REVIEW_OPTIONS = ['', 'PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'] as const;
const STATUS_OPTIONS = ['', 'ACTIVE', 'EXPIRED', 'ARCHIVED', 'REMOVED', 'NEEDS_RECHECK'] as const;

export default function AdminJobsPage() {
  const [reviewStatus, setReviewStatus] = useState('PENDING');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<JobsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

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
    try {
      await adminApi.post(`/api/v1/admin/jobs/${id}/${action}`, action === 'reject' ? { reason: 'Rejected from admin UI' } : {});
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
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

      {result ? (
        <>
          <p className="text-sm text-muted">{result.meta.total} jobs match</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-muted">
                <tr>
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
              onClick={() => setPage((p) => p - 1)}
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
              onClick={() => setPage((p) => p + 1)}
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
