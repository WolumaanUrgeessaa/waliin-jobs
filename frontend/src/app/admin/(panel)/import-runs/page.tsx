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
      .then((r) => {
        setRuns(r.data);
        setTotal(r.meta.total);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Import runs</h1>
      <div className="flex items-end gap-3">
        <div>
          <label htmlFor="run-status" className="block text-xs font-medium text-muted">
            Status
          </label>
          <select
            id="run-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          >
            {STATUS_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v || 'All'}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <p className="text-sm text-muted">{total} runs</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr>
              <th className="py-2 pr-3">Source</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Started (UTC)</th>
              <th className="py-2 pr-3">Fetched</th>
              <th className="py-2 pr-3">Created</th>
              <th className="py-2 pr-3">Updated</th>
              <th className="py-2 pr-3">Dupes</th>
              <th className="py-2">Errors</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((run) => (
              <tr key={run.id} className="border-t border-slate-100">
                <td className="py-2 pr-3">{run.source.name}</td>
                <td className="py-2 pr-3">{run.status}</td>
                <td className="py-2 pr-3 text-muted">{run.startedAt.slice(0, 16).replace('T', ' ')}</td>
                <td className="py-2 pr-3">{run.fetchedCount}</td>
                <td className="py-2 pr-3">{run.createdCount}</td>
                <td className="py-2 pr-3">{run.updatedCount}</td>
                <td className="py-2 pr-3">{run.duplicateCount}</td>
                <td className="py-2">{run.errorCount}</td>
              </tr>
            ))}
            {runs.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-3 text-muted">
                  No import runs match.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
