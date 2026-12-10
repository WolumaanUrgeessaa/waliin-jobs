'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';

type VisibilityData = { recruiterDiscoverable: boolean; totalViews30Days: number; totalImpressions30Days: number; daily: Array<{ date: string; views: number; impressions: number }> };

export default function CandidateVisibilityPage() {
  const [data, setData] = useState<VisibilityData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    candidateApi.get<{ data: VisibilityData }>('/profile/visibility/analytics')
      .then(({ data: value }) => { if (active) setData(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Visibility analytics could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <main className="mx-auto max-w-4xl px-4 py-10 text-sm text-muted">Loading profile visibility…</main>;
  if (error || !data) return <main className="mx-auto max-w-4xl px-4 py-10"><Link href="/career" className="text-sm font-semibold text-brand">← Career workspace</Link><p role="alert" className="mt-4 text-sm text-red-700">{error || 'Visibility analytics are unavailable.'}</p></main>;
  const maximum = Math.max(1, ...data.daily.flatMap((item) => [item.views, item.impressions]));
  return <main className="mx-auto max-w-4xl px-4 py-8"><Link href="/career" className="text-sm font-semibold text-brand hover:underline">← Career workspace</Link><header className="mt-3 border-b border-line pb-5"><h1 className="text-2xl font-bold text-ink">Profile visibility</h1><p className="mt-1 text-sm text-muted">Privacy-preserving, aggregate views of your public opt-in recruiter profile.</p></header>
    <section className="mt-6 rounded-2xl border border-line bg-bg p-5"><h2 className="text-lg font-bold text-ink">Recruiter discovery</h2><p className="mt-2 text-sm text-muted">Current setting: <strong className="text-ink">{data.recruiterDiscoverable ? 'Opted in' : 'Private'}</strong>. Change this in your career profile. Directory profile visits are counted in daily totals without recording visitor identity.</p><Link href="/career#profile" className="mt-4 inline-flex rounded-lg border border-line px-4 py-2 text-sm font-semibold text-brand">Manage visibility setting</Link>{data.recruiterDiscoverable ? <Link href="/candidates" className="ml-3 mt-4 inline-flex rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">View candidate directory</Link> : null}</section>
    <section className="mt-5 rounded-2xl border border-line bg-bg p-5"><h2 className="text-lg font-bold text-ink">Visibility · last 30 days</h2><p className="mt-1 text-xs text-muted">Directory impressions count appearances in recruiter search results. Views count visits to your full public profile.</p><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl border border-line p-4"><p className="text-xs text-muted">Directory impressions</p><strong className="text-3xl text-ink">{data.totalImpressions30Days}</strong></div><div className="rounded-xl border border-line p-4"><p className="text-xs text-muted">Profile views</p><strong className="text-3xl text-ink">{data.totalViews30Days}</strong></div></div><ol aria-label="Daily candidate visibility over the last 30 days" className="mt-6 flex h-28 items-end gap-1">{data.daily.map((item) => <li key={item.date} title={`${item.date}: ${item.impressions} impressions, ${item.views} views`} aria-label={`${item.date}: ${item.impressions} impressions, ${item.views} views`} className="flex min-w-0 flex-1 items-end gap-px"><span className="w-1/2 rounded-t bg-brand/50" style={{ height: item.impressions ? `${Math.max(8, Math.round((item.impressions / maximum) * 100))}%` : '3px' }} /><span className="w-1/2 rounded-t bg-brand" style={{ height: item.views ? `${Math.max(8, Math.round((item.views / maximum) * 100))}%` : '3px' }} /></li>)}</ol><p className="mt-3 text-xs text-muted"><span className="text-brand/70">■</span> Directory impressions <span className="ml-3 text-brand">■</span> Profile views</p><p className="mt-2 text-xs text-muted">Only aggregate daily counts are stored. No viewer identifiers or browsing history are collected. Counts may include repeated visits or appearances by the same person.</p></section>
  </main>;
}
