'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

interface AdminSource {
  id: string;
  name: string;
  baseUrl: string;
  sourceType: string;
  permissionStatus: string;
  termsUrl: string | null;
  robotsTxtUrl: string | null;
  attributionText: string | null;
  notes: string | null;
  enabled: boolean;
  scheduleMinutes: number;
  rateLimit: number | null;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  jobCount: number;
}

interface EditForm {
  scheduleMinutes: string;
  rateLimit: string;
  termsUrl: string;
  robotsTxtUrl: string;
  attributionText: string;
  notes: string;
  integrationConfig: string;
}

const emptyEditForm: EditForm = {
  scheduleMinutes: '360',
  rateLimit: '',
  termsUrl: '',
  robotsTxtUrl: '',
  attributionText: '',
  notes: '',
  integrationConfig: '',
};

function validateHttpUrl(label: string, value: string): string | null {
  if (value && !/^https?:\/\//i.test(value)) {
    return `${label} must start with http:// or https://`;
  }
  return null;
}

export default function AdminSourcesPage() {
  const [sources, setSources] = useState<AdminSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', baseUrl: '', sourceType: 'API', attributionText: '' });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(emptyEditForm);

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

  async function openEdit(source: AdminSource) {
    setEditingId(source.id);
    setError(null);
    setNotice(null);
    setEditForm({
      scheduleMinutes: String(source.scheduleMinutes),
      rateLimit: source.rateLimit === null ? '' : String(source.rateLimit),
      termsUrl: source.termsUrl ?? '',
      robotsTxtUrl: source.robotsTxtUrl ?? '',
      attributionText: source.attributionText ?? '',
      notes: source.notes ?? '',
      integrationConfig: '',
    });
    setBusyId(source.id);
    try {
      const detail = await adminApi.get<{ data: AdminSource & { integrationConfig: unknown } }>(
        `/api/v1/admin/sources/${source.id}`,
      );
      const config = detail.data.integrationConfig;
      setEditForm((f) => ({
        ...f,
        integrationConfig:
          config && typeof config === 'object' && Object.keys(config as object).length > 0
            ? JSON.stringify(config, null, 2)
            : '',
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load source detail');
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit(id: string) {
    setError(null);
    setNotice(null);

    const schedule = Number(editForm.scheduleMinutes);
    if (!Number.isInteger(schedule) || schedule < 5 || schedule > 10080) {
      setError('Schedule must be a whole number of minutes between 5 and 10080.');
      return;
    }

    let rateLimit: number | null = null;
    if (editForm.rateLimit.trim()) {
      rateLimit = Number(editForm.rateLimit.trim());
      if (!Number.isInteger(rateLimit) || rateLimit < 1 || rateLimit > 10000) {
        setError('Rate limit must be a whole number between 1 and 10000 requests per minute (or empty).');
        return;
      }
    }

    const termsError = validateHttpUrl('Terms URL', editForm.termsUrl.trim());
    const robotsError = validateHttpUrl('Robots URL', editForm.robotsTxtUrl.trim());
    if (termsError || robotsError) {
      setError(termsError ?? robotsError);
      return;
    }

    const rawConfig = editForm.integrationConfig.trim();
    let integrationConfig: Record<string, unknown> = {};
    if (rawConfig) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawConfig);
      } catch {
        setError('Integration config must be valid JSON.');
        return;
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        setError('Integration config must be a JSON object.');
        return;
      }
      integrationConfig = parsed as Record<string, unknown>;
    }

    setBusyId(id);
    try {
      await adminApi.patch(`/api/v1/admin/sources/${id}`, {
        scheduleMinutes: schedule,
        rateLimit,
        termsUrl: editForm.termsUrl.trim() || null,
        robotsTxtUrl: editForm.robotsTxtUrl.trim() || null,
        attributionText: editForm.attributionText.trim() || null,
        notes: editForm.notes.trim() || null,
        integrationConfig,
      });
      setNotice('Source updated.');
      setEditingId(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  async function testSource(id: string) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await adminApi.post<{ data: { ok: boolean; message: string; durationMs: number } }>(
        `/api/v1/admin/sources/${id}/test`,
      );
      setNotice(`Test ${res.data.ok ? 'OK' : 'failed'} — ${res.data.message} (${res.data.durationMs}ms)`);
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

  const inputClass = 'rounded-md border border-slate-300 px-2 py-1.5 text-sm';
  const labelClass = 'text-xs font-semibold text-slate-700';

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
          className={inputClass}
        />
        <input
          required
          type="url"
          placeholder="https://example.com/jobs"
          value={form.baseUrl}
          onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))}
          className={inputClass}
        />
        <select
          value={form.sourceType}
          onChange={(e) => setForm((f) => ({ ...f, sourceType: e.target.value }))}
          className={inputClass}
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
          className={inputClass}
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
              <Fragment key={s.id}>
                <tr className="border-t border-slate-100 align-top">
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
                    <p className="mt-1 text-xs text-muted">
                      every {s.scheduleMinutes} min{s.rateLimit ? ` · ${s.rateLimit}/min` : ''}
                    </p>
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
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => (editingId === s.id ? setEditingId(null) : void openEdit(s))}
                        className="text-brand hover:underline disabled:opacity-50"
                      >
                        {editingId === s.id ? 'Close' : 'Edit'}
                      </button>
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
                {editingId === s.id ? (
                  <tr className="border-t border-slate-100 bg-slate-50">
                    <td colSpan={6} className="py-3">
                      <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
                        <label className="space-y-1">
                          <span className={labelClass}>Schedule (minutes, 5–10080)</span>
                          <input
                            value={editForm.scheduleMinutes}
                            onChange={(e) => setEditForm((f) => ({ ...f, scheduleMinutes: e.target.value }))}
                            inputMode="numeric"
                            className={`${inputClass} w-full`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className={labelClass}>Rate limit (requests/min, empty = default)</span>
                          <input
                            value={editForm.rateLimit}
                            onChange={(e) => setEditForm((f) => ({ ...f, rateLimit: e.target.value }))}
                            inputMode="numeric"
                            placeholder="e.g. 10"
                            className={`${inputClass} w-full`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className={labelClass}>Terms URL</span>
                          <input
                            type="url"
                            value={editForm.termsUrl}
                            onChange={(e) => setEditForm((f) => ({ ...f, termsUrl: e.target.value }))}
                            placeholder="https://example.com/terms"
                            className={`${inputClass} w-full`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className={labelClass}>Robots.txt URL</span>
                          <input
                            type="url"
                            value={editForm.robotsTxtUrl}
                            onChange={(e) => setEditForm((f) => ({ ...f, robotsTxtUrl: e.target.value }))}
                            placeholder="https://example.com/robots.txt"
                            className={`${inputClass} w-full`}
                          />
                        </label>
                        <label className="space-y-1 sm:col-span-2">
                          <span className={labelClass}>Attribution text</span>
                          <input
                            value={editForm.attributionText}
                            onChange={(e) => setEditForm((f) => ({ ...f, attributionText: e.target.value }))}
                            placeholder="Imported from example.com"
                            className={`${inputClass} w-full`}
                          />
                        </label>
                        <label className="space-y-1 sm:col-span-2">
                          <span className={labelClass}>Notes (permission record, audit context)</span>
                          <textarea
                            value={editForm.notes}
                            onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                            rows={2}
                            className={`${inputClass} w-full`}
                          />
                        </label>
                        <label className="space-y-1 sm:col-span-2">
                          <span className={labelClass}>Integration config (JSON object)</span>
                          <textarea
                            value={editForm.integrationConfig}
                            onChange={(e) => setEditForm((f) => ({ ...f, integrationConfig: e.target.value }))}
                            rows={6}
                            spellCheck={false}
                            placeholder='{"discovery":{"type":"sitemap","urlPattern":"/job/"},"detail":{"selectors":{"title":{"selector":"h1"}}}}'
                            className={`${inputClass} w-full font-mono text-xs`}
                          />
                          <span className="block text-xs text-muted">
                            Adapter-specific config. HTML example: discovery (sitemap / sitemapIndex / listing) plus
                            detail selectors (attr, regex, html, self supported). Leave empty to clear.
                          </span>
                        </label>
                        <div className="flex gap-3 sm:col-span-2">
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() => void saveEdit(s.id)}
                            className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-50"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-white"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
