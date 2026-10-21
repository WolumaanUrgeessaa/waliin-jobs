'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

interface AdminSource {
  id: string;
  name: string;
  baseUrl: string;
  sourceType: string;
  permissionStatus: string;
  attributionText: string | null;
  notes: string | null;
  enabled: boolean;
  scheduleMinutes: number;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  jobCount: number;
}

export default function AdminSourcesPage() {
  const [sources, setSources] = useState<AdminSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', baseUrl: '', sourceType: 'API', attributionText: '' });

  const load = useCallback(() => {
    adminApi
      .get<{ data: AdminSource[] }>('/api/v1/admin/sources')
      .then((r) => {
        setSources(r.data);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createSource(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await adminApi.post('/api/v1/admin/sources', {
        name: form.name,
        baseUrl: form.baseUrl,
        sourceType: form.sourceType,
        attributionText: form.attributionText || null,
      });
      setForm({ name: '', baseUrl: '', sourceType: 'API', attributionText: '' });
      setNotice('Source created (disabled, pending permission review).');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  async function patchSource(id: string, body: Record<string, unknown>, label: string) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await adminApi.patch(`/api/v1/admin/sources/${id}`, body);
      setNotice(`${label} OK.`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${label} failed`);
    } finally {
      setBusyId(null);
    }
  }

  async function testSource(id: string) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await adminApi.post<{ data: { ok: boolean; statusCode: number | null; durationMs: number; error?: string } }>(
        `/api/v1/admin/sources/${id}/test`,
      );
      setNotice(
        res.data.ok
          ? `Test OK — HTTP ${res.data.statusCode} in ${res.data.durationMs}ms`
          : `Test failed — ${res.data.error ?? `HTTP ${res.data.statusCode ?? '?'}`}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setBusyId(null);
    }
  }

  async function runSource(id: string) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await adminApi.post<{ data: { runId: string; queued: boolean }; message: string }>(
        `/api/v1/admin/sources/${id}/run`,
        {},
      );
      setNotice(`Run ${res.data.runId} — ${res.message}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Run failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Sources</h1>
      <p className="text-sm text-muted">
        New sources are disabled by default and require permission review before running.
      </p>

      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {notice ? <p className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">{notice}</p> : null}

      <form onSubmit={(e) => void createSource(e)} className="grid max-w-2xl gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <h2 className="text-sm font-semibold text-slate-800 sm:col-span-2">Add source</h2>
        <input
          required
          placeholder="Name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <input
          required
          type="url"
          placeholder="https://example.com/jobs"
          value={form.baseUrl}
          onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <select
          value={form.sourceType}
          onChange={(e) => setForm((f) => ({ ...f, sourceType: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        >
          {['API', 'RSS', 'CSV', 'HTML', 'MANUAL'].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
        <input
          placeholder="Attribution text"
          value={form.attributionText}
          onChange={(e) => setForm((f) => ({ ...f, attributionText: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <button type="submit" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand/90 sm:col-span-2">
          Create source
        </button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr>
              <th className="py-2 pr-3">Name</th>
              <th className="py-2 pr-3">Type</th>
              <th className="py-2 pr-3">Permission</th>
              <th className="py-2 pr-3">Enabled</th>
              <th className="py-2 pr-3">Jobs</th>
              <th className="py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((s) => (
              <tr key={s.id} className="border-t border-slate-100 align-top">
                <td className="max-w-xs py-2 pr-3">
                  <p className="font-medium text-slate-900">{s.name}</p>
                  <a
                    href={s.baseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate text-xs text-brand hover:underline"
                  >
                    {s.baseUrl}
                  </a>
                  {s.lastError ? <p className="mt-1 text-xs text-red-700">{s.lastError.slice(0, 100)}</p> : null}
                </td>
                <td className="py-2 pr-3">{s.sourceType}</td>
                <td className="py-2 pr-3">
                  <select
                    value={s.permissionStatus}
                    disabled={busyId === s.id}
                    onChange={(e) => void patchSource(s.id, { permissionStatus: e.target.value }, 'Permission updated')}
                    className="rounded-md border border-slate-300 px-1.5 py-1 text-xs"
                  >
                    {['PENDING_REVIEW', 'PERMITTED', 'DENIED'].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2 pr-3">
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => void patchSource(s.id, { enabled: !s.enabled }, s.enabled ? 'Disabled' : 'Enabled')}
                    className={`rounded px-2 py-1 text-xs font-semibold ${s.enabled ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {s.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </td>
                <td className="py-2 pr-3">{s.jobCount}</td>
                <td className="py-2">
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <button type="button" disabled={busyId === s.id} onClick={() => void testSource(s.id)} className="text-brand hover:underline disabled:opacity-50">
                      Test
                    </button>
                    <button
                      type="button"
                      disabled={busyId === s.id || !s.enabled || s.permissionStatus !== 'PERMITTED'}
                      onClick={() => void runSource(s.id)}
                      className="text-brand hover:underline disabled:opacity-40"
                      title={!s.enabled || s.permissionStatus !== 'PERMITTED' ? 'Enable + permit the source first' : undefined}
                    >
                      Run now
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
