'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  safeMetadata: Record<string, unknown> | null;
  createdAt: string;
  actor: { id: string; email: string; name: string | null } | null;
}

export default function AdminAuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (action) params.set('action', action);
    if (entityType) params.set('entityType', entityType);
    adminApi
      .get<{ data: AuditEntry[]; meta: { total: number } }>(`/api/v1/admin/audit-logs?${params.toString()}`)
      .then((r) => {
        setEntries(r.data);
        setTotal(r.meta.total);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, [action, entityType]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Audit log</h1>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="audit-action" className="block text-xs font-medium text-muted">
            Action
          </label>
          <input
            id="audit-action"
            placeholder="e.g. job.approved"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="audit-entity" className="block text-xs font-medium text-muted">
            Entity type
          </label>
          <input
            id="audit-entity"
            placeholder="e.g. job"
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <p className="text-sm text-muted">{total} entries (IPs stored as salted hashes only)</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr>
              <th className="py-2 pr-3">Time (UTC)</th>
              <th className="py-2 pr-3">Actor</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Entity</th>
              <th className="py-2">Metadata</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-t border-slate-100 align-top">
                <td className="py-2 pr-3 whitespace-nowrap text-muted">{e.createdAt.slice(0, 19).replace('T', ' ')}</td>
                <td className="py-2 pr-3">{e.actor?.email ?? '—'}</td>
                <td className="py-2 pr-3 font-medium">{e.action}</td>
                <td className="py-2 pr-3 text-xs text-muted">
                  {e.entityType}
                  {e.entityId ? ` · ${e.entityId.slice(0, 8)}` : ''}
                </td>
                <td className="max-w-xs py-2 text-xs text-muted">{e.safeMetadata ? JSON.stringify(e.safeMetadata) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
