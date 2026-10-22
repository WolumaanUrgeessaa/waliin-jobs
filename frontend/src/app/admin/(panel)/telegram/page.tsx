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

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  QUEUED: 'bg-blue-100 text-blue-800',
  POSTED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-700',
  SKIPPED: 'bg-slate-100 text-slate-600',
  CANCELLED: 'bg-slate-100 text-slate-600',
};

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
      .then((r) => {
        setConfig(r.data);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
    const query = statusFilter ? `?status=${statusFilter}&pageSize=100` : '?pageSize=100';
    adminApi
      .get<{ data: Publication[]; meta: { total: number } }>(`/api/v1/admin/telegram/publications${query}`)
      .then((r) => {
        setPublications(r.data);
        setTotal(r.meta.total);
      })
      .catch(() => undefined);
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function createChannel(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await adminApi.post('/api/v1/admin/telegram/channels', {
        channelKey: form.channelKey,
        channelId: form.channelId,
        name: form.name || null,
      });
      setForm({ channelKey: '', channelId: '', name: '' });
      setNotice('Channel created (manual approval by default).');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    } finally {
      setBusy(false);
    }
  }

  async function patchChannel(id: string, body: Record<string, unknown>, label: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await adminApi.patch(`/api/v1/admin/telegram/channels/${id}`, body);
      setNotice(`${label} OK.`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${label} failed`);
    } finally {
      setBusy(false);
    }
  }

  async function testChannel(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await adminApi.post<{ data: { ok: boolean; botUsername?: string; chatTitle?: string } }>(
        `/api/v1/admin/telegram/channels/${id}/test`,
      );
      setNotice(
        `Connection OK — bot @${res.data.botUsername ?? '?'} → ${res.data.chatTitle ?? 'channel'} reachable.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection test failed');
    } finally {
      setBusy(false);
    }
  }

  async function publicationAction(id: string, action: 'approve' | 'retry' | 'cancel') {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await adminApi.post(`/api/v1/admin/telegram/publications/${id}/${action}`);
      setNotice(`Publication ${action} OK.`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${action} failed`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Telegram publishing</h1>

      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {notice ? <p className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">{notice}</p> : null}

      {config ? (
        <div className="grid max-w-3xl gap-2 rounded-lg border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
          <p>
            <span className="font-semibold text-slate-700">Publishing enabled (env):</span>{' '}
            {config.publishingEnabled ? 'yes' : 'no'}
          </p>
          <p>
            <span className="font-semibold text-slate-700">Bot token configured:</span>{' '}
            {config.tokenConfigured ? 'yes' : 'no'}
          </p>
          <p>
            <span className="font-semibold text-slate-700">Default mode:</span> {config.defaultMode}
          </p>
          <p className="text-xs text-muted">
            The bot token is read from server environment only and is never shown or stored in this panel.
          </p>
        </div>
      ) : null}

      <form
        onSubmit={(e) => void createChannel(e)}
        className="grid max-w-2xl gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3"
      >
        <h2 className="text-sm font-semibold text-slate-800 sm:col-span-3">Add channel</h2>
        <input
          required
          placeholder="Channel key (unique)"
          value={form.channelKey}
          onChange={(e) => setForm((f) => ({ ...f, channelKey: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <input
          required
          placeholder="@channel or chat id"
          value={form.channelId}
          onChange={(e) => setForm((f) => ({ ...f, channelId: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <input
          placeholder="Display name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand/90 sm:col-span-3 disabled:opacity-50"
        >
          Create channel
        </button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr>
              <th className="py-2 pr-3">Channel</th>
              <th className="py-2 pr-3">Mode</th>
              <th className="py-2 pr-3">Enabled</th>
              <th className="py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {config?.channels.map((c) => (
              <tr key={c.id} className="border-t border-slate-100 align-top">
                <td className="max-w-xs py-2 pr-3">
                  <p className="font-medium text-slate-900">{c.name ?? c.channelKey}</p>
                  <p className="truncate text-xs text-muted">
                    {c.channelId} · {c.channelKey}
                  </p>
                </td>
                <td className="py-2 pr-3">
                  <select
                    value={c.publishMode}
                    disabled={busy}
                    onChange={(e) => void patchChannel(c.id, { publishMode: e.target.value }, 'Mode updated')}
                    className="rounded-md border border-slate-300 px-1.5 py-1 text-xs"
                  >
                    <option value="DISABLED">DISABLED</option>
                    <option value="MANUAL_APPROVAL">MANUAL_APPROVAL</option>
                    <option value="AUTOMATIC">AUTOMATIC</option>
                  </select>
                </td>
                <td className="py-2 pr-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void patchChannel(c.id, { enabled: !c.enabled }, c.enabled ? 'Disabled' : 'Enabled')}
                    className={`rounded px-2 py-1 text-xs font-semibold ${
                      c.enabled ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {c.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </td>
                <td className="py-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void testChannel(c.id)}
                    className="text-xs font-semibold text-brand hover:underline disabled:opacity-50"
                  >
                    Test connection
                  </button>
                </td>
              </tr>
            ))}
            {config && config.channels.length === 0 ? (
              <tr className="border-t border-slate-100">
                <td colSpan={4} className="py-3 text-sm text-muted">
                  No channels yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold text-slate-800">
          Publication history{' '}
          <span className="font-normal text-muted">({total})</span>
        </h2>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1 text-xs"
        >
          <option value="">All statuses</option>
          {['PENDING', 'QUEUED', 'POSTED', 'FAILED', 'CANCELLED'].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr>
              <th className="py-2 pr-3">Job</th>
              <th className="py-2 pr-3">Channel</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Attempts</th>
              <th className="py-2 pr-3">Posted</th>
              <th className="py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {publications.map((p) => (
              <tr key={p.id} className="border-t border-slate-100 align-top">
                <td className="max-w-xs py-2 pr-3">
                  <p className="truncate font-medium text-slate-900">{p.job.title}</p>
                  <p className="truncate text-xs text-muted">{p.job.employerName ?? '—'}</p>
                  {p.lastErrorMessage ? (
                    <p className="mt-1 text-xs text-red-700">
                      {p.lastErrorCode ? `[${p.lastErrorCode}] ` : ''}
                      {p.lastErrorMessage.slice(0, 120)}
                    </p>
                  ) : null}
                </td>
                <td className="py-2 pr-3 text-xs">{p.channel.channelKey}</td>
                <td className="py-2 pr-3">
                  <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[p.status] ?? 'bg-slate-100'}`}>
                    {p.status}
                  </span>
                </td>
                <td className="py-2 pr-3">{p.attempts}</td>
                <td className="py-2 pr-3 text-xs">
                  {p.postedAt ? new Date(p.postedAt).toLocaleString() : '—'}
                </td>
                <td className="py-2">
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    {p.status === 'PENDING' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void publicationAction(p.id, 'approve')}
                        className="text-green-700 hover:underline disabled:opacity-50"
                      >
                        Approve
                      </button>
                    ) : null}
                    {p.status === 'FAILED' || p.status === 'CANCELLED' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void publicationAction(p.id, 'retry')}
                        className="text-brand hover:underline disabled:opacity-50"
                      >
                        Retry
                      </button>
                    ) : null}
                    {p.status === 'PENDING' || p.status === 'QUEUED' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void publicationAction(p.id, 'cancel')}
                        className="text-red-700 hover:underline disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {publications.length === 0 ? (
              <tr className="border-t border-slate-100">
                <td colSpan={6} className="py-3 text-sm text-muted">
                  No publications yet — approve a job to create one, or use the publish endpoint per job.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
