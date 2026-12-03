'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

type Report = { generatedAt: string; period: { label: string; from: string | null; to: string }; publicMinimumCount: number; definitions: Record<string, string>; metrics: Record<string, { value: number | null; suppressed: boolean } | number | null>; applicationStatusCounts: Record<string, number> };
const labels: Record<string, string> = { registeredCandidates: 'Registered candidates', activeJobSeekers: 'Active job seekers', submittedApplications: 'Submitted applications', verifiedHiredCandidates: 'Verified hired candidates', verifiedPlacements: 'Verified placements', selfReportedOutcomes: 'Unverified self-reports', employmentSuccessRate: 'Verified employment rate', applicationToHireRate: 'Application to hire rate' };

export default function AdminImpactPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => { void adminApi.get<{ data: Report }>('/api/v1/admin/impact').then((result) => setReport(result.data)).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Impact report could not be loaded.')); }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  return <main className="space-y-6"><header><h1 className="text-2xl font-bold text-ink">Waliin Impact analytics</h1><p className="mt-1 text-sm text-muted">Current calculated data. Self-reports are separate from verified employment.</p></header>
    {error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
    {!report && !error ? <p className="text-sm text-muted">Loading analytics…</p> : null}
    {report ? <><p className="text-xs text-muted">Reporting period: {report.period.label}</p><section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(report.metrics).map(([key, value]) => { const metric = typeof value === 'object' && value !== null && 'value' in value ? value : null; return <article key={key} className="rounded-lg border border-line bg-white p-4"><p className="text-xs text-muted">{labels[key] ?? key}</p><p className="mt-2 text-2xl font-bold text-ink">{metric ? metric.value === null ? 'Suppressed' : labels[key]?.toLowerCase().includes('rate') ? `${(metric.value * 100).toFixed(1)}%` : metric.value.toLocaleString() : typeof value === 'number' ? value.toLocaleString() : '—'}</p><p className="mt-2 text-xs text-muted">{report.definitions[key] ?? ''}</p></article>; })}</section>
      <section className="rounded-lg border border-line p-4"><h2 className="font-semibold text-ink">Application statuses</h2><dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{Object.entries(report.applicationStatusCounts).map(([status, count]) => <div key={status}><dt className="text-xs text-muted">{status.replaceAll('_', ' ')}</dt><dd className="font-semibold text-ink">{count.toLocaleString()}</dd></div>)}</dl></section>
      <p className="text-xs text-muted">Generated {new Date(report.generatedAt).toLocaleString()} · Public minimum cohort: {report.publicMinimumCount}. Rates do not imply a causal membership effect.</p></> : null}
  </main>;
}
