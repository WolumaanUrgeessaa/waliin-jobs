'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';

type Target = { id: string; slug: string; title: string; employerName: string | null; locationText: string | null; matchScore: number };
type Roadmap = {
  target: { id: string; slug: string; title: string; employerName: string | null; locationText: string | null; experienceLevel: string; categoryName: string | null; matchScore: number };
  currentPosition: { title: string | null; yearsExperience: number | null };
  progressionPathway: { from: string | null; to: string; description: string };
  potentialGaps: Array<{ term: string; kind: string; evidence: string; reviewPrompt: string }>;
  trainingRecommendations: Array<{ area: string; suggestion: string }>;
  certificationRecommendations: Array<{ focus: string; suggestion: string }>;
  milestones: Array<{ order: number; title: string; action: string; evidence: string }>;
  methodology: string;
};
type RoadmapResponse = { data: { targets: Target[]; roadmap: Roadmap | null } };

export default function CareerRoadmapPage() {
  const [targets, setTargets] = useState<Target[]>([]);
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (jobId?: string) => {
    setLoading(true);
    setError('');
    try {
      const query = jobId ? `?jobId=${encodeURIComponent(jobId)}` : '';
      const response = await candidateApi.get<RoadmapResponse>(`/profile/career-roadmap${query}`);
      setTargets(response.data.targets);
      setRoadmap(response.data.roadmap);
      setSelectedId(response.data.roadmap?.target.id ?? '');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your career roadmap could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return <main className="mx-auto max-w-4xl px-4 py-8">
    <Link href="/career" className="text-sm font-semibold text-brand hover:underline">← Career workspace</Link>
    <header className="mt-3 border-b border-line pb-5"><p className="text-xs font-bold uppercase tracking-wide text-brand">C8 · Career development</p><h1 className="mt-1 text-2xl font-bold text-ink">Skill gaps & career roadmap</h1><p className="mt-2 max-w-3xl text-sm text-muted">Explore skills and evidence against active approved vacancies, then review practical development steps. You choose the target; this comparison does not decide your eligibility or prescribe a career.</p></header>

    {error ? <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p> : null}
    <section className="mt-5 rounded-2xl border border-line bg-bg p-5">
      <label className="block text-sm font-semibold text-ink">Target vacancy<select aria-label="Target vacancy for career roadmap" value={selectedId} onChange={(event) => { setSelectedId(event.target.value); if (event.target.value) void load(event.target.value); else void load(); }} disabled={loading || targets.length === 0} className="mt-2 w-full rounded-lg border border-line bg-bg px-3 py-2 font-normal"><option value="">{targets.length ? 'Choose an active vacancy' : 'No active approved vacancies are available'}</option>{targets.map((target) => <option key={target.id} value={target.id}>{target.title} · {target.matchScore}% profile text match{target.employerName ? ` · ${target.employerName}` : ''}</option>)}</select></label>
      {loading ? <p className="mt-4 text-sm text-muted">Building your roadmap…</p> : null}
      {!loading && !roadmap && !error ? <p className="mt-4 text-sm text-muted">No active approved vacancies are available for comparison yet. Add your target role under Career interests or check again when new vacancies are approved.</p> : null}
    </section>

    {roadmap ? <>
      <section className="mt-5 rounded-2xl border border-line bg-bg p-5"><h2 className="text-lg font-bold text-ink">Exploratory pathway</h2><p className="mt-2 text-sm text-muted">{roadmap.progressionPathway.description}</p><p className="mt-3 text-sm"><span className="font-semibold text-ink">Current position:</span> <span className="text-muted">{roadmap.currentPosition.title || 'Not added'}{roadmap.currentPosition.yearsExperience === null ? '' : ` · ${roadmap.currentPosition.yearsExperience} years saved experience`}</span></p><p className="mt-1 text-sm"><span className="font-semibold text-ink">Target:</span> <Link href={`/jobs/${roadmap.target.slug}`} className="text-brand hover:underline">{roadmap.target.title}</Link><span className="text-muted"> · {roadmap.target.experienceLevel.toLowerCase()} · {roadmap.target.matchScore}% profile text match</span></p></section>

      <section className="mt-5 rounded-2xl border border-line bg-bg p-5"><h2 className="text-lg font-bold text-ink">Potential skill areas to review</h2><p className="mt-1 text-xs text-muted">These are unmatched terms from the vacancy description, not verified skill deficiencies.</p>{roadmap.potentialGaps.length ? <ul className="mt-4 space-y-3">{roadmap.potentialGaps.map((gap) => <li key={gap.term} className="rounded-lg border border-line p-3"><h3 className="font-semibold text-ink">{gap.term}</h3><p className="mt-1 text-xs text-muted">{gap.evidence}</p><p className="mt-2 text-sm text-ink">{gap.reviewPrompt}</p></li>)}</ul> : <p className="mt-3 text-sm text-muted">No unmatched vacancy-description terms were found by the text comparison. You can still review your work samples and compare another target.</p>}</section>

      <section className="mt-5 rounded-2xl border border-line bg-bg p-5"><h2 className="text-lg font-bold text-ink">Training ideas</h2>{roadmap.trainingRecommendations.length ? <ul className="mt-3 space-y-3">{roadmap.trainingRecommendations.map((item) => <li key={item.area} className="text-sm text-muted"><strong className="text-ink">{item.area}:</strong> {item.suggestion}</li>)}</ul> : <p className="mt-3 text-sm text-muted">No training topic was inferred from unmatched terms. Review the full vacancy and choose learning based on your goals.</p>}</section>

      {roadmap.certificationRecommendations.length ? <section className="mt-5 rounded-2xl border border-line bg-bg p-5"><h2 className="text-lg font-bold text-ink">Credential considerations</h2><ul className="mt-3 space-y-3">{roadmap.certificationRecommendations.map((item) => <li key={item.focus} className="text-sm text-muted"><strong className="text-ink">Review: {item.focus}.</strong> {item.suggestion}</li>)}</ul></section> : null}

      <section className="mt-5 rounded-2xl border border-line bg-bg p-5"><h2 className="text-lg font-bold text-ink">Development milestones</h2><ol className="mt-4 space-y-4">{roadmap.milestones.map((milestone) => <li key={milestone.order} className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-light text-xs font-bold text-brand">{milestone.order}</span><div><h3 className="font-semibold text-ink">{milestone.title}</h3><p className="mt-1 text-sm text-muted">{milestone.action}</p><p className="mt-1 text-xs text-muted"><strong>Evidence:</strong> {milestone.evidence}</p></div></li>)}</ol></section>

      <p className="mt-5 rounded-xl bg-surface p-4 text-xs leading-5 text-muted">{roadmap.methodology} Consider checking several vacancies for repeated skills and requirements before deciding what training or credential is worthwhile.</p>
    </> : null}
  </main>;
}
