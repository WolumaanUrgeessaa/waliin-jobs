'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { adminApi }  from '@/lib/adminApi';
import { toast }     from '@/lib/toast';
import { Button }    from '@/components/ui/Button';
import { Input }     from '@/components/ui/Input';
import { Select }    from '@/components/ui/Select';
import { Textarea }  from '@/components/ui/Textarea';
import { FormField } from '@/components/ui/FormField';
import { Spinner }   from '@/components/ui/Spinner';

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
  const [sources,   setSources]   = useState<AdminSource[]>([]);
  const [loading,   setLoading]   = useState(false);
  const [busyId,    setBusyId]    = useState<string | null>(null);
  const [form,      setForm]      = useState({ name: '', baseUrl: '', sourceType: 'API', attributionText: '' });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm,  setEditForm]  = useState<EditForm>(emptyEditForm);

  const load = useCallback(() => {
    setLoading(true);
    adminApi
      .get<{ data: AdminSource[] }>('/api/v1/admin/sources')
      .then((r) => { setSources(r.data); setLoading(false); })
      .catch((err: unknown) => {
        toast.error('Failed to load sources', err instanceof Error ? err.message : undefined);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [load]);

  async function createSource(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminApi.post('/api/v1/admin/sources', {
        name: form.name, baseUrl: form.baseUrl,
        sourceType: form.sourceType, attributionText: form.attributionText || null,
      });
      setForm({ name: '', baseUrl: '', sourceType: 'API', attributionText: '' });
      toast.info('Source created — disabled pending permission review.');
      load();
    } catch (err) {
      toast.error('Create failed', err instanceof Error ? err.message : undefined);
    }
  }

  async function patchSource(id: string, body: Record<string, unknown>, label: string) {
    setBusyId(id);
    try {
      await adminApi.patch(`/api/v1/admin/sources/${id}`, body);
      toast.success(label);
      load();
    } catch (err) {
      toast.error(`${label} failed`, err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  async function openEdit(source: AdminSource) {
    setEditingId(source.id);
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
            ? JSON.stringify(config, null, 2) : '',
      }));
    } catch (err) {
      toast.error('Failed to load source detail', err instanceof Error ? err.message : undefined);
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit(id: string) {
    const schedule = Number(editForm.scheduleMinutes);
    if (!Number.isInteger(schedule) || schedule < 5 || schedule > 10080) {
      toast.error('Schedule must be a whole number of minutes between 5 and 10080.');
      return;
    }

    let rateLimit: number | null = null;
    if (editForm.rateLimit.trim()) {
      rateLimit = Number(editForm.rateLimit.trim());
      if (!Number.isInteger(rateLimit) || rateLimit < 1 || rateLimit > 10000) {
        toast.error('Rate limit must be a whole number between 1 and 10000 (or empty).');
        return;
      }
    }

    const termsError  = validateHttpUrl('Terms URL',  editForm.termsUrl.trim());
    const robotsError = validateHttpUrl('Robots URL', editForm.robotsTxtUrl.trim());
    if (termsError || robotsError) { toast.error(termsError ?? robotsError ?? ''); return; }
    const rawConfig = editForm.integrationConfig.trim();
    let integrationConfig: Record<string, unknown> = {};
    if (rawConfig) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawConfig);
      } catch {
        toast.error('Integration config must be valid JSON.');
        return;
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        toast.error('Integration config must be a JSON object.');
        return;
      }
      integrationConfig = parsed as Record<string, unknown>;
    }

    setBusyId(id);
    try {
      await adminApi.patch(`/api/v1/admin/sources/${id}`, {
        scheduleMinutes: schedule, rateLimit,
        termsUrl: editForm.termsUrl.trim() || null,
        robotsTxtUrl: editForm.robotsTxtUrl.trim() || null,
        attributionText: editForm.attributionText.trim() || null,
        notes: editForm.notes.trim() || null,
        integrationConfig,
      });
      toast.success('Source updated');
      setEditingId(null);
      load();
    } catch (err) {
      toast.error('Update failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  async function testSource(id: string) {
    setBusyId(id);
    try {
      const res = await adminApi.post<{ data: { ok: boolean; message: string; durationMs: number } }>(
        `/api/v1/admin/sources/${id}/test`,
      );
      if (res.data.ok) {
        toast.success(`Test OK — ${res.data.message}`, `${res.data.durationMs}ms`);
      } else {
        toast.warning(`Test failed — ${res.data.message}`);
      }
    } catch (err) {
      toast.error('Test failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  async function runSource(id: string) {
    setBusyId(id);
    try {
      const res = await adminApi.post<{ data: { runId: string; queued: boolean }; message: string }>(
        `/api/v1/admin/sources/${id}/run`, {},
      );
      toast.info(`Run queued — ${res.message}`);
    } catch (err) {
      toast.error('Run failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="font-display text-xl font-bold text-ink">Sources</h1>
      <p className="text-sm text-muted">
        New sources are disabled by default and require permission review before running.
      </p>

      {/* Add source form */}
      <form onSubmit={(e) => void createSource(e)} className="grid max-w-2xl gap-3 rounded-xl border border-line bg-bg p-4 sm:grid-cols-2">
        <h2 className="text-sm font-semibold text-ink sm:col-span-2">Add source</h2>
        <Input required placeholder="Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <Input required type="url" placeholder="https://example.com/jobs" value={form.baseUrl} onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))} />
        <Select value={form.sourceType} onChange={(e) => setForm((f) => ({ ...f, sourceType: e.target.value }))}>
          {['API','RSS','CSV','HTML','MANUAL'].map((v) => <option key={v} value={v}>{v}</option>)}
        </Select>
        <Input placeholder="Attribution text" value={form.attributionText} onChange={(e) => setForm((f) => ({ ...f, attributionText: e.target.value }))} />
        <div className="sm:col-span-2"><Button type="submit" className="w-full">Create source</Button></div>
      </form>

      {/* Sources table */}
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted"><Spinner size="sm" label="" /> Loading sources…</div>
      ) : (
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-surface text-xs uppercase text-muted">
              <th className="px-3 py-2.5">Name</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5">Permission</th>
              <th className="px-3 py-2.5">Enabled</th>
              <th className="px-3 py-2.5">Jobs</th>
              <th className="px-3 py-2.5">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((s) => (
              <Fragment key={s.id}>
                <tr className="border-b border-line align-top hover:bg-surface/50">
                  <td className="max-w-xs px-3 py-2.5">
                    <p className="font-medium text-ink">{s.name}</p>
                    <a href={s.baseUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-brand hover:underline">{s.baseUrl}</a>
                    <p className="mt-1 text-xs text-muted">every {s.scheduleMinutes} min{s.rateLimit ? ` · ${s.rateLimit}/min` : ''}</p>
                    {s.lastError ? <p className="mt-1 text-xs text-danger">{s.lastError.slice(0, 100)}</p> : null}
                  </td>
                  <td className="px-3 py-2.5 text-muted">{s.sourceType}</td>
                  <td className="px-3 py-2.5">
                    <Select value={s.permissionStatus} disabled={busyId === s.id} onChange={(e) => void patchSource(s.id, { permissionStatus: e.target.value }, 'Permission updated')} className="w-36 text-xs">
                      {['PENDING_REVIEW','PERMITTED','DENIED'].map((v) => <option key={v} value={v}>{v}</option>)}
                    </Select>
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => void patchSource(s.id, { enabled: !s.enabled }, s.enabled ? 'Source disabled' : 'Source enabled')}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${s.enabled ? 'bg-success-light text-success-dark' : 'bg-surface text-muted border border-line'}`}
                    >
                      {s.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-muted">{s.jobCount}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-3 text-xs font-semibold">
                      <button type="button" disabled={busyId === s.id} onClick={() => (editingId === s.id ? setEditingId(null) : void openEdit(s))} className="text-brand hover:underline disabled:opacity-50">
                        {editingId === s.id ? 'Close' : 'Edit'}
                      </button>
                      <button type="button" disabled={busyId === s.id} onClick={() => void testSource(s.id)} className="text-brand hover:underline disabled:opacity-50">
                        Test
                      </button>
                      <button type="button" disabled={busyId === s.id || !s.enabled || s.permissionStatus !== 'PERMITTED'} onClick={() => void runSource(s.id)} className="text-brand hover:underline disabled:opacity-40" title={!s.enabled || s.permissionStatus !== 'PERMITTED' ? 'Enable + permit the source first' : undefined}>
                        Run now
                      </button>
                    </div>
                  </td>
                </tr>
                {editingId === s.id ? (
                  <tr className="border-t border-line bg-surface/50">
                    <td colSpan={6} className="px-3 py-4">
                      <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
                        <FormField label="Schedule (minutes, 5–10080)">
                          <Input value={editForm.scheduleMinutes} onChange={(e) => setEditForm((f) => ({ ...f, scheduleMinutes: e.target.value }))} inputMode="numeric" />
                        </FormField>
                        <FormField label="Rate limit (req/min, empty = default)">
                          <Input value={editForm.rateLimit} onChange={(e) => setEditForm((f) => ({ ...f, rateLimit: e.target.value }))} inputMode="numeric" placeholder="e.g. 10" />
                        </FormField>
                        <FormField label="Terms URL">
                          <Input type="url" value={editForm.termsUrl} onChange={(e) => setEditForm((f) => ({ ...f, termsUrl: e.target.value }))} placeholder="https://example.com/terms" />
                        </FormField>
                        <FormField label="Robots.txt URL">
                          <Input type="url" value={editForm.robotsTxtUrl} onChange={(e) => setEditForm((f) => ({ ...f, robotsTxtUrl: e.target.value }))} placeholder="https://example.com/robots.txt" />
                        </FormField>
                        <FormField label="Attribution text" className="sm:col-span-2">
                          <Input value={editForm.attributionText} onChange={(e) => setEditForm((f) => ({ ...f, attributionText: e.target.value }))} placeholder="Imported from example.com" />
                        </FormField>
                        <FormField label="Notes (permission record, audit context)" className="sm:col-span-2">
                          <Textarea value={editForm.notes} onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))} rows={2} />
                        </FormField>
                        <FormField label="Integration config (JSON object)" hint="Adapter-specific config. Leave empty to clear." className="sm:col-span-2">
                          <Textarea value={editForm.integrationConfig} onChange={(e) => setEditForm((f) => ({ ...f, integrationConfig: e.target.value }))} rows={6} spellCheck={false} placeholder='{"discovery":{"type":"sitemap"}}' className="font-mono text-xs" />
                        </FormField>
                        <div className="flex gap-3 sm:col-span-2">
                          <Button size="sm" disabled={busyId === s.id} onClick={() => void saveEdit(s.id)}>Save</Button>
                          <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>Cancel</Button>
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
      )}
    </div>
  );
}
