'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

interface ImportRun {
  id: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  fetchedCount: number;
  createdCount: number;
  updatedCount: number;
  duplicateCount: number;
  errorCount: number;
  summary: string | null;
  source: { id: string; name: string };
}

const STATUS_OPTIONS = ['', 'PENDING', 'RUNNING', 'SUCCEEDED', 'PARTIAL', 'FAILED'] as const;

const STATUS_COLOR: Record<string, string> = {
  SUCCEEDED: 'text-success font-semibold',
  FAILED:    'text-danger font-semibold',
  RUNNING:   'text-brand font-semibold',
  PARTIAL:   'text-warning font-semibold',
};

export default function AdminImportRunsPage() {
  const [status, setStatus] = useState('');
  const [runs, setRuns] = useState<ImportRun[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    adminApi
      .get<{ data: ImportRun[]; meta: { total: number } }>(`/api/v1/admin/import-runs?${params.toString()}`)
      .then((r) => { setRuns(r.data); setTotal(r.meta.total); setError(null); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, [status]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-ink">Import runs</h1>

      <div className="flex items-end gap-3">
        <div>
          <label htmlFor="run-status" className="block text-xs font-medium text-muted">Status</label>
          <select
            id="run-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 rounded-md border border-line bg-bg px-2 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {STATUS_OPTIONS.map((v) => (
              <option key={v} value={v}>{v || 'All'}</option>
            ))}
          </select>
        </div>
      </div>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <p className="text-sm text-muted">{total} runs</p>

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-surface text-xs uppercase text-muted">
            <tr>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Started (UTC)</th>
              <th className="px-4 py-3">Fetched</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Updated</th>
              <th className="px-4 py-3">Dupes</th>
              <th className="px-4 py-3">Errors</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((run) => (
              <tr key={run.id} className="border-b border-line last:border-0 hover:bg-surface/50">
                <td className="px-4 py-2 font-medium text-ink">{run.source.name}</td>
                <td className={`px-4 py-2 ${STATUS_COLOR[run.status] ?? 'text-muted'}`}>{run.status}</td>
                <td className="px-4 py-2 text-muted">{run.startedAt.slice(0, 16).replace('T', ' ')}</td>
                <td className="px-4 py-2">{run.fetchedCount}</td>
                <td className="px-4 py-2">{run.createdCount}</td>
                <td className="px-4 py-2">{run.updatedCount}</td>
                <td className="px-4 py-2">{run.duplicateCount}</td>
                <td className="px-4 py-2">{run.errorCount}</td>
              </tr>
            ))}
            {runs.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-muted">No import runs match.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
