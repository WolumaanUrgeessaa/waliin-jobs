'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { adminApi } from '@/lib/adminApi';
import { toast }    from '@/lib/toast';
import { Spinner }  from '@/components/ui/Spinner';

interface DashboardData {
  jobs: Record<string, number>;
  sources: {
    total: number;
    enabled: number;
    failing: number;
    failingDetails: Array<{ id: string; name: string; lastError: string | null }>;
  };
  recentImports: Array<{
    id: string;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    source: { id: string; name: string };
  }>;
  freshness: { activePostedLast7Days: number; lastImportAt: string | null };
}

const STATUS_COLOR: Record<string, string> = {
  SUCCESS:   'text-success font-semibold',
  FAILED:    'text-danger  font-semibold',
  RUNNING:   'text-brand   font-semibold',
  PARTIAL:   'text-warning font-semibold',
};

export default function AdminDashboardPage() {
  const [data,    setData]    = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi
      .get<DashboardData>('/api/v1/admin/dashboard')
      .then((d) => { setData(d); setLoading(false); })
      .catch((err: unknown) => {
        toast.error('Dashboard failed to load', err instanceof Error ? err.message : undefined);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-3 text-sm text-muted">
        <Spinner size="sm" label="" />
        Loading dashboard…
      </div>
    );
  }

  if (!data) return null;

  const cards: Array<{ label: string; value: number; href?: string }> = [
    { label: 'Pending review',      value: data.jobs.pending  ?? 0, href: '/admin/jobs?reviewStatus=PENDING' },
    { label: 'Approved',            value: data.jobs.approved ?? 0 },
    { label: 'Flagged',             value: data.jobs.flagged  ?? 0 },
    { label: 'Rejected',            value: data.jobs.rejected ?? 0 },
    { label: 'Active listings',     value: data.jobs.active   ?? 0 },
    { label: 'Posted last 7 days',  value: data.freshness.activePostedLast7Days },
  ];

  return (
    <div className="space-y-8">
      <h1 className="font-display text-xl font-bold text-ink">Dashboard</h1>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="rounded-xl border border-line bg-bg p-4 shadow-xs">
            <p className="text-xs font-medium text-muted">{card.label}</p>
            <p className="mt-1 text-2xl font-bold text-ink">{card.value}</p>
            {card.href && (
              <Link href={card.href} className="mt-1 block text-xs font-medium text-brand hover:underline">
                View →
              </Link>
            )}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Sources health */}
        <section>
          <h2 className="text-sm font-semibold text-ink">Sources</h2>
          <p className="mt-1 text-sm text-muted">
            {data.sources.total} total · {data.sources.enabled} enabled · {data.sources.failing} failing
          </p>
          {data.sources.failingDetails.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {data.sources.failingDetails.map((s) => (
                <li key={s.id} className="rounded-lg border border-danger/30 bg-danger-light px-3 py-2 text-sm">
                  <span className="font-semibold text-ink">{s.name}</span>
                  <span className="text-muted">: {s.lastError?.slice(0, 120)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-success">No enabled sources are failing.</p>
          )}
          <Link href="/admin/sources" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">
            Manage sources →
          </Link>
        </section>

        {/* Recent import runs */}
        <section>
          <h2 className="text-sm font-semibold text-ink">Recent import runs</h2>
          <div className="mt-3 overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-surface text-xs uppercase text-muted">
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Started</th>
                </tr>
              </thead>
              <tbody>
                {data.recentImports.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-muted">No import runs yet.</td>
                  </tr>
                ) : (
                  data.recentImports.map((run) => (
                    <tr key={run.id} className="border-b border-line last:border-0 hover:bg-surface/50">
                      <td className="px-3 py-2 font-medium text-ink">{run.source.name}</td>
                      <td className={`px-3 py-2 ${STATUS_COLOR[run.status] ?? 'text-muted'}`}>
                        {run.status}
                      </td>
                      <td className="px-3 py-2 text-muted">
                        {new Date(run.startedAt).toISOString().slice(0, 16).replace('T', ' ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
