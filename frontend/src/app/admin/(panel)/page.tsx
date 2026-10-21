'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { adminApi } from '@/lib/adminApi';

interface DashboardData {
  jobs: Record<string, number>;
  sources: { total: number; enabled: number; failing: number; failingDetails: Array<{ id: string; name: string; lastError: string | null }> };
  recentImports: Array<{
    id: string;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    source: { id: string; name: string };
  }>;
  freshness: { activePostedLast7Days: number; lastImportAt: string | null };
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .get<DashboardData>('/api/v1/admin/dashboard')
      .then(setData)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, []);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!data) return <p className="text-sm text-muted">Loading dashboard…</p>;

  const cards: Array<{ label: string; value: number }> = [
    { label: 'Pending review', value: data.jobs.pending ?? 0 },
    { label: 'Approved', value: data.jobs.approved ?? 0 },
    { label: 'Flagged', value: data.jobs.flagged ?? 0 },
    { label: 'Rejected', value: data.jobs.rejected ?? 0 },
    { label: 'Active listings', value: data.jobs.active ?? 0 },
    { label: 'Posted last 7 days', value: data.freshness.activePostedLast7Days },
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-muted">{card.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{card.value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="text-sm font-semibold text-slate-800">Sources</h2>
          <p className="mt-1 text-sm text-muted">
            {data.sources.total} total · {data.sources.enabled} enabled · {data.sources.failing} failing
          </p>
          {data.sources.failingDetails.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {data.sources.failingDetails.map((s) => (
                <li key={s.id} className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm">
                  <span className="font-semibold">{s.name}</span>: {s.lastError?.slice(0, 120)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">No enabled sources are failing.</p>
          )}
          <Link href="/admin/sources" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">
            Manage sources
          </Link>
        </section>
        <section>
          <h2 className="text-sm font-semibold text-slate-800">Recent import runs</h2>
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs uppercase text-muted">
              <tr>
                <th className="py-1 pr-2">Source</th>
                <th className="py-1 pr-2">Status</th>
                <th className="py-1">Started</th>
              </tr>
            </thead>
            <tbody>
              {data.recentImports.map((run) => (
                <tr key={run.id} className="border-t border-slate-100">
                  <td className="py-2 pr-2">{run.source.name}</td>
                  <td className="py-2 pr-2">{run.status}</td>
                  <td className="py-2 text-muted">{new Date(run.startedAt).toISOString().slice(0, 16).replace('T', ' ')}</td>
                </tr>
              ))}
              {data.recentImports.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-2 text-muted">
                    No import runs yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
