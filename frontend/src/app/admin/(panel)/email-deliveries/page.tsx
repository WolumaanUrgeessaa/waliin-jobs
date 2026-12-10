'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';
import { toast } from '@/lib/toast';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';

type FailedDelivery = {
  id: string;
  applicationId: string;
  type: string;
  title: string;
  attempts: number;
  retryGeneration: number;
  firstAttemptAt: string | null;
  lastError: string | null;
  createdAt: string;
  recipientName: string | null;
  recipientEmailMasked: string;
  referenceNumber: string;
  jobTitle: string;
  retryMayDuplicate: boolean;
};

type FailureResponse = {
  data: FailedDelivery[];
  meta: { total: number; page: number; pageSize: number; totalPages: number; emailEnabled: boolean };
};

function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Unknown';
}

function label(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, (letter) => letter.toUpperCase());
}

export default function AdminEmailDeliveriesPage() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<FailureResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setResult(await adminApi.get<FailureResponse>(`/api/v1/admin/email-deliveries?page=${page}&pageSize=25`));
    } catch (error) {
      toast.error('Email delivery failures could not be loaded', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function retry(delivery: FailedDelivery) {
    const message = delivery.retryMayDuplicate
      ? 'The provider idempotency window has expired or is unknown. If the provider accepted an earlier attempt, retrying may send a duplicate. Continue?'
      : 'Retry this failed notification email?';
    if (!window.confirm(message)) return;

    setBusyId(delivery.id);
    try {
      const response = await adminApi.post<{ data: { retryMayDuplicate: boolean } }>(`/api/v1/admin/email-deliveries/${delivery.id}/retry`);
      toast.success(response.data.retryMayDuplicate ? 'Email queued with a new provider idempotency key' : 'Email queued for retry');
      await load();
    } catch (error) {
      toast.error('Email retry could not be queued', error instanceof Error ? error.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  const meta = result?.meta;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-xl font-bold text-ink">Email delivery failures</h1>
        <p className="mt-1 text-sm text-muted">Review terminal application notification email failures and queue a controlled retry.</p>
      </header>

      {meta && !meta.emailEnabled ? (
        <div role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm text-ink">
          Email delivery is disabled in the backend configuration. Failures can be reviewed, but retries require email to be enabled.
        </div>
      ) : null}

      <div className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm text-ink">
        Retrying a message after the provider’s idempotency window may send a duplicate if an earlier request was accepted but its result was not recorded. A confirmation is required for every retry.
      </div>

      {loading ? <div className="flex items-center gap-3 py-8 text-sm text-muted"><Spinner size="sm" label="" /> Loading email failures…</div> : null}
      {!loading && result?.data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center">
          <h2 className="font-semibold text-ink">No terminal email failures</h2>
          <p className="mt-2 text-sm text-muted">Failed deliveries will appear here for administrator review.</p>
        </div>
      ) : null}

      {!loading && result && result.data.length > 0 ? (
        <div className="space-y-4">
          {result.data.map((delivery) => (
            <article key={delivery.id} className="rounded-xl border border-line bg-bg p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-ink">{delivery.title}</h2>
                    <span className="rounded-full bg-danger-light px-2 py-0.5 text-xs font-semibold text-danger">Failed</span>
                  </div>
                  <p className="mt-1 text-sm text-muted">{label(delivery.type)} · {delivery.jobTitle}</p>
                  <p className="mt-1 text-sm text-muted">
                    Candidate: {delivery.recipientName ?? 'Unnamed'} ({delivery.recipientEmailMasked}) · Reference{' '}
                    <Link href={`/admin/applications/${delivery.applicationId}`} className="font-medium text-brand hover:underline">{delivery.referenceNumber}</Link>
                  </p>
                  <dl className="mt-3 grid gap-2 text-xs text-muted sm:grid-cols-2 lg:grid-cols-4">
                    <div><dt className="font-semibold text-ink">Failure code</dt><dd className="mt-0.5 break-words">{delivery.lastError ?? 'Not recorded'}</dd></div>
                    <div><dt className="font-semibold text-ink">Attempts</dt><dd className="mt-0.5">{delivery.attempts}</dd></div>
                    <div><dt className="font-semibold text-ink">First attempt</dt><dd className="mt-0.5">{formatDate(delivery.firstAttemptAt)}</dd></div>
                    <div><dt className="font-semibold text-ink">Event created</dt><dd className="mt-0.5">{formatDate(delivery.createdAt)}</dd></div>
                  </dl>
                  {delivery.retryMayDuplicate ? <p className="mt-3 text-xs font-medium text-warning">Provider idempotency window expired or unknown. Retrying can create a duplicate email.</p> : null}
                </div>
                <Button type="button" size="sm" disabled={!meta?.emailEnabled || busyId === delivery.id} loading={busyId === delivery.id} onClick={() => void retry(delivery)}>
                  Retry email
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</Button>
          <span className="text-muted">Page {page} of {meta.totalPages} · {meta.total} failed</span>
          <Button type="button" variant="outline" size="sm" disabled={page >= meta.totalPages || loading} onClick={() => setPage((current) => current + 1)}>Next</Button>
        </div>
      ) : null}
    </div>
  );
}
