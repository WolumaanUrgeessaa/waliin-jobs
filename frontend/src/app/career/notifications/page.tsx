'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';
import { toast } from '@/lib/toast';
import { Spinner } from '@/components/ui/Spinner';

type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

type NotificationResponse = { data: Notification[]; meta: { unreadCount: number } };
type NotificationPreferences = { applicationUpdates: boolean; interviews: boolean; reminders: boolean };
const defaultPreferences: NotificationPreferences = { applicationUpdates: true, interviews: true, reminders: true };

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export default function CareerNotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [savingPreferences, setSavingPreferences] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await candidateApi.get<NotificationResponse>('/notifications');
      setNotifications(response.data);
      setUnreadCount(response.meta.unreadCount);
      const preferenceResponse = await candidateApi.get<{ data: NotificationPreferences }>('/notifications/preferences');
      setPreferences(preferenceResponse.data);
    } catch (error) {
      toast.error('Notifications could not be loaded', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, []);

  async function savePreferences() {
    setSavingPreferences(true);
    try {
      const response = await candidateApi.put<{ data: NotificationPreferences }>('/notifications/preferences', preferences);
      setPreferences(response.data);
      toast.success('Notification preferences saved');
    } catch (error) {
      toast.error('Notification preferences could not be saved', error instanceof Error ? error.message : undefined);
    } finally {
      setSavingPreferences(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function markRead(id: string) {
    setBusyId(id);
    try {
      const response = await candidateApi.patch<{ data: Notification }>(`/notifications/${id}/read`, {});
      setNotifications((current) => current.map((item) => item.id === id ? response.data : item));
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (error) {
      toast.error('Notification could not be marked read', error instanceof Error ? error.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    setBusyId('all');
    try {
      await candidateApi.post('/notifications/read-all');
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => item.readAt ? item : { ...item, readAt }));
      setUnreadCount(0);
      toast.success('All notifications marked read');
    } catch (error) {
      toast.error('Notifications could not be updated', error instanceof Error ? error.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <Link href="/career" className="text-sm font-semibold text-brand hover:underline">← Career workspace</Link>
          <h1 className="mt-3 text-2xl font-bold text-ink">Notifications</h1>
          <p className="mt-1 text-sm text-muted">Application updates, interview changes, and due follow-up reminders.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/career/applications" className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-surface">My applications</Link>
          <button type="button" onClick={() => void markAllRead()} disabled={unreadCount === 0 || busyId === 'all'} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50">{busyId === 'all' ? 'Saving…' : `Mark all read${unreadCount ? ` (${unreadCount})` : ''}`}</button>
        </div>
      </header>

      <section aria-label="Notification preferences" className="mt-6 rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-ink">Notification preferences</h2><p className="mt-1 text-sm text-muted">Choose which application alerts you receive in your inbox and by email.</p></div><button type="button" onClick={() => void savePreferences()} disabled={savingPreferences} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm font-semibold text-ink disabled:opacity-50">{savingPreferences ? 'Saving…' : 'Save preferences'}</button></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">{([['applicationUpdates', 'Application updates'], ['interviews', 'Interview notifications'], ['reminders', 'Follow-up reminders']] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={preferences[key]} onChange={(event) => setPreferences((current) => ({ ...current, [key]: event.target.checked }))} />{label}</label>)}</div>
      </section>

      {loading ? <div className="flex items-center gap-3 py-10 text-sm text-muted"><Spinner size="sm" label="" /> Loading notifications…</div> : notifications.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-line p-8 text-center">
          <h2 className="font-semibold text-ink">You’re all caught up</h2>
          <p className="mt-2 text-sm text-muted">New application and reminder updates will appear here.</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {notifications.map((item) => (
            <li key={item.id} className={`rounded-xl border p-4 ${item.readAt ? 'border-line bg-bg' : 'border-brand/40 bg-surface'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-ink">{item.title}</h2>
                    {!item.readAt ? <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand">New</span> : null}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{item.body}</p>
                  <p className="mt-2 text-xs text-muted">{formatDate(item.createdAt)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {item.href ? <Link href={item.href} onClick={() => { if (!item.readAt) void markRead(item.id); }} className="text-sm font-semibold text-brand hover:underline">View</Link> : null}
                  {!item.readAt ? <button type="button" onClick={() => void markRead(item.id)} disabled={busyId === item.id} className="text-sm font-medium text-muted hover:text-ink disabled:opacity-50">{busyId === item.id ? 'Saving…' : 'Mark read'}</button> : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
