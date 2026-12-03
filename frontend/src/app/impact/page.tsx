'use client';

import { useEffect, useState } from 'react';

type Metric = { value: number | null; suppressed: boolean };
type Impact = { generatedAt: string; period: { label: string; from: string | null; to: string }; publicMinimumCount: number; definitions: Record<string, string>; metrics: Record<string, Metric | number | null> };
const labels: Record<string, string> = {
  registeredCandidates: 'Registered candidates', activeJobSeekers: 'Active job seekers', submittedApplications: 'Submitted applications',
  verifiedHiredCandidates: 'Candidates with verified employment', verifiedPlacements: 'Verified employment placements', selfReportedOutcomes: 'Self-reported outcomes',
};

export default function ImpactPage() {
  const [impact, setImpact] = useState<Impact | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
      void fetch(`${baseUrl}/api/v1/impact`, { cache: 'no-store' }).then(async (response) => {
        if (!response.ok) throw new Error('Impact data is temporarily unavailable.');
        const payload = await response.json() as { data: Impact };
        setImpact(payload.data);
      }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Impact data is temporarily unavailable.'));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const counts = impact ? Object.entries(impact.metrics).filter((entry): entry is [string, Metric] => typeof entry[1] === 'object' && entry[1] !== null && 'value' in entry[1]) : [];
  const hasVerifiedData = impact?.metrics.verifiedHiredCandidates && (impact.metrics.verifiedHiredCandidates as Metric).value !== null;
  return <main className="mx-auto max-w-6xl space-y-8 px-4 py-12">
    <header className="max-w-3xl"><p className="text-sm font-semibold uppercase tracking-wide text-brand">Waliin Impact</p><h1 className="mt-2 text-3xl font-bold text-ink">Career Success</h1><p className="mt-3 text-muted">A transparent view of career outcomes recorded and verified through Waliin Jobs.</p></header>
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p> : !impact ? <p className="text-sm text-muted">Loading current impact data…</p> : <>
      <p className="text-xs text-muted">Reporting period: {impact.period.label}</p>
      <section aria-label="Impact metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{counts.map(([key, metric]) => <article key={key} className="rounded-xl border border-line bg-white p-5"><p className="text-sm text-muted">{labels[key] ?? key}</p><p className="mt-2 text-3xl font-bold text-ink">{metric.value === null ? '—' : metric.value.toLocaleString()}</p>{metric.suppressed ? <p className="mt-2 text-xs text-muted">Hidden to protect candidate privacy.</p> : null}</article>)}</section>
      {!hasVerifiedData ? <aside className="rounded-xl border border-dashed border-line p-6"><h2 className="font-semibold text-ink">Verified outcome data is not available yet</h2><p className="mt-2 text-sm text-muted">Verified hire totals and success rates appear after enough employment reports have been reviewed. Self-reported outcomes are shown separately and are not counted as verified employment.</p></aside> : null}
      <section className="rounded-xl bg-surface p-6"><h2 className="text-lg font-bold text-ink">Methodology and reporting</h2><p className="mt-2 text-sm text-muted">Verified employment includes outcomes confirmed by an administrator or verified against private evidence. Candidates with multiple jobs count once in the candidate total and once per verified placement in the placements total. Public counts below {impact.publicMinimumCount} are suppressed. Rates use verified candidates divided by registered candidates and are omitted when the privacy threshold is not met.</p><p className="mt-3 text-xs text-muted">Calculated from current records · Last updated {new Date(impact.generatedAt).toLocaleString()}</p></section>
    </>}
  </main>;
}
