'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

interface TelegramChannel {
  id: string;
  channelKey: string;
  channelId: string;
  name: string | null;
  enabled: boolean;
  publishMode: 'DISABLED' | 'MANUAL_APPROVAL' | 'AUTOMATIC';
}

interface Publication {
  id: string;
  status: 'PENDING' | 'QUEUED' | 'POSTED' | 'FAILED' | 'SKIPPED' | 'CANCELLED';
  attempts: number;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  queuedAt: string | null;
  postedAt: string | null;
  createdAt: string;
  job: { id: string; slug: string; title: string; employerName: string | null };
  channel: { id: string; channelKey: string; channelId: string };
}

interface ConfigData {
  publishingEnabled: boolean;
  defaultMode: string;
  tokenConfigured: boolean;
  channels: TelegramChannel[];
  publicationCounts: Array<{ status: string; count: number }>;
}

/* Uses semantic tokens — each status badge adapts automatically to dark mode */
const STATUS_STYLE: Record<string, string> = {
  PENDING:   'bg-warning-light text-warning-dark',
  QUEUED:    'bg-info-light text-info-dark',
  POSTED:    'bg-success-light text-success-dark',
  FAILED:    'bg-danger-light text-danger-dark',
  SKIPPED:   'bg-surface text-muted border border-line',
  CANCELLED: 'bg-surface text-muted border border-line',
};

const inputCls = 'rounded-md border border-line bg-bg px-2 py-1.5 text-sm text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-brand';

export default function AdminTelegramPage() {
  const [config, setConfig] = useState<ConfigData | null>(null);
  const [publications, setPublications] = useState<Publication[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ channelKey: '', channelId: '', name: '' });

  const load = useCallback(() => {
    adminApi
      .get<{ data: ConfigData }>('/api/v1/admin/telegram')
      .then((r) => { setConfig(r.data); setError(null); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
    const query = statusFilter ? `?status=${statusFilter}&pageSize=100` : '?pageSize=100';
    adminApi
      .get<{ data: Publication[]; meta: { total: number } }>(`/api/v1/admin/telegram/publications${query}`)
      .then((r) => { setPublications(r.data); setTotal(r.meta.total); })
      .catch(() => undefined);
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  async function createChannel(e: React.FormEvent) {
    e.preventDefault(); setError(null); setNotice(null); setBusy(true);
    try {
      await adminApi.post('/api/v1/admin/telegram/channels', {
        channelKey: form.channelKey, channelId: form.channelId, name: form.name || null,
      });
      setForm({ channelKey: '', channelId: '', name: '' });
      setNotice('Channel created (manual approval by default).'); load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    } finally { setBusy(false); }
  }

  async function patchChannel(id: string, body: Record<string, unknown>, label: string) {
    setBusy(true); setError(null); setNotice(null);
    try {
      await adminApi.patch(`/api/v1/admin/telegram/channels/${id}`, body);
      setNotice(`${label} OK.`); load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${label} failed`);
    } finally { setBusy(false); }
  }

  async function testChannel(id: string) {
    setBusy(true); setError(null); setNotice(null);
    try {
      const res = await adminApi.post<{ data: { ok: boolean; botUsername?: string; chatTitle?: string } }>(
        `/api/v1/admin/telegram/channels/${id}/test`,
      );
      setNotice(`Connection OK — bot @${res.data.botUsername ?? '?'} → ${res.data.chatTitle ?? 'channel'} reachable.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection test failed');
    } finally { setBusy(false); }
  }

  async function publicationAction(id: string, action: 'approve' | 'retry' | 'cancel') {
    setBusy(true); setError(null); setNotice(null);
    try {
      await adminApi.post(`/api/v1/admin/telegram/publications/${id}/${action}`);
      setNotice(`Publication ${action} OK.`); load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${action} failed`);
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-ink">Telegram publishing</h1>

      {error  ? <p role="alert" className="rounded-md bg-danger-light px-3 py-2 text-sm text-danger-dark">{error}</p>  : null}
      {notice ? <p            className="rounded-md bg-info-light  px-3 py-2 text-sm text-info-dark">{notice}</p>    : null}

      {config ? (
        <div className="grid max-w-3xl gap-2 rounded-lg border border-line bg-bg p-4 text-sm sm:grid-cols-2">
          <p><span className="font-semibold text-ink">Publishing enabled (env):</span> {config.publishingEnabled ? 'yes' : 'no'}</p>
          <p><span className="font-semibold text-ink">Bot token configured:</span> {config.tokenConfigured ? 'yes' : 'no'}</p>
          <p><span className="font-semibold text-ink">Default mode:</span> {config.defaultMode}</p>
          <p className="text-xs text-muted">Bot token is read from server environment only and never shown in this panel.</p>
        </div>
      ) : null}

      <form onSubmit={(e) => void createChannel(e)} className="grid max-w-2xl gap-3 rounded-lg border border-line bg-bg p-4 sm:grid-cols-3">
        <h2 className="text-sm font-semibold text-ink sm:col-span-3">Add channel</h2>
        <input required placeholder="Channel key (unique)" value={form.channelKey} onChange={(e) => setForm((f) => ({ ...f, channelKey: e.target.value }))} className={inputCls} />
        <input required placeholder="@channel or chat id"  value={form.channelId}  onChange={(e) => setForm((f) => ({ ...f, channelId: e.target.value }))}  className={inputCls} />
        <input          placeholder="Display name"         value={form.name}       onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}        className={inputCls} />
        <button type="submit" disabled={busy} className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50 sm:col-span-3">
          Create channel
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-surface text-xs uppercase text-muted">
            <tr>
              <th className="px-4 py-3">Channel</th>
              <th className="px-4 py-3">Mode</th>
              <th className="px-4 py-3">Enabled</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {config?.channels.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-0 align-top hover:bg-surface/50">
                <td className="max-w-xs px-4 py-2">
                  <p className="font-medium text-ink">{c.name ?? c.channelKey}</p>
                  <p className="truncate text-xs text-muted">{c.channelId} · {c.channelKey}</p>
                </td>
                <td className="px-4 py-2">
                  <select
                    value={c.publishMode}
                    disabled={busy}
                    onChange={(e) => void patchChannel(c.id, { publishMode: e.target.value }, 'Mode updated')}
                    className="rounded-md border border-line bg-bg px-1.5 py-1 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand"
                  >
                    <option value="DISABLED">DISABLED</option>
                    <option value="MANUAL_APPROVAL">MANUAL_APPROVAL</option>
                    <option value="AUTOMATIC">AUTOMATIC</option>
                  </select>
                </td>
                <td className="px-4 py-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void patchChannel(c.id, { enabled: !c.enabled }, c.enabled ? 'Disabled' : 'Enabled')}
                    className={`rounded px-2 py-1 text-xs font-semibold disabled:opacity-50 ${
                      c.enabled ? 'bg-success-light text-success-dark' : 'bg-surface text-muted border border-line'
                    }`}
                  >
                    {c.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </td>
                <td className="px-4 py-2">
                  <button type="button" disabled={busy} onClick={() => void testChannel(c.id)} className="text-xs font-semibold text-brand hover:underline disabled:opacity-50">
                    Test connection
                  </button>
                </td>
              </tr>
            ))}
            {config && config.channels.length === 0 ? (
              <tr className="border-b border-line">
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-muted">No channels yet.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold text-ink">
          Publication history <span className="font-normal text-muted">({total})</span>
        </h2>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-line bg-bg px-2 py-1 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand"
        >
          <option value="">All statuses</option>
          {['PENDING', 'QUEUED', 'POSTED', 'FAILED', 'CANCELLED'].map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-surface text-xs uppercase text-muted">
            <tr>
              <th className="px-4 py-3">Job</th>
              <th className="px-4 py-3">Channel</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Attempts</th>
              <th className="px-4 py-3">Posted</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {publications.map((p) => (
              <tr key={p.id} className="border-b border-line last:border-0 align-top hover:bg-surface/50">
                <td className="max-w-xs px-4 py-2">
                  <p className="truncate font-medium text-ink">{p.job.title}</p>
                  <p className="truncate text-xs text-muted">{p.job.employerName ?? '—'}</p>
                  {p.lastErrorMessage ? (
                    <p className="mt-1 text-xs text-danger">
                      {p.lastErrorCode ? `[${p.lastErrorCode}] ` : ''}{p.lastErrorMessage.slice(0, 120)}
                    </p>
                  ) : null}
                </td>
                <td className="px-4 py-2 text-xs text-muted">{p.channel.channelKey}</td>
                <td className="px-4 py-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[p.status] ?? 'bg-surface text-muted'}`}>
                    {p.status}
                  </span>
                </td>
                <td className="px-4 py-2">{p.attempts}</td>
                <td className="px-4 py-2 text-xs text-muted">{p.postedAt ? new Date(p.postedAt).toLocaleString() : '—'}</td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    {p.status === 'PENDING' ? (
                      <button type="button" disabled={busy} onClick={() => void publicationAction(p.id, 'approve')} className="text-success-dark hover:underline disabled:opacity-50">Approve</button>
                    ) : null}
                    {(p.status === 'FAILED' || p.status === 'CANCELLED') ? (
                      <button type="button" disabled={busy} onClick={() => void publicationAction(p.id, 'retry')} className="text-brand hover:underline disabled:opacity-50">Retry</button>
                    ) : null}
                    {(p.status === 'PENDING' || p.status === 'QUEUED') ? (
                      <button type="button" disabled={busy} onClick={() => void publicationAction(p.id, 'cancel')} className="text-danger hover:underline disabled:opacity-50">Cancel</button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {publications.length === 0 ? (
              <tr className="border-b border-line">
                <td colSpan={6} className="px-4 py-6 text-center text-sm text-muted">
                  No publications yet — approve a job to create one.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
