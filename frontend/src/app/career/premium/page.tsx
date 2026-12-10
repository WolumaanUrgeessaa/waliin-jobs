'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';

type Plan = { id: string; name: string; slug: string; billingCycle: string; priceAmount: number | null; currency: string; features: string[] };
type PremiumSnapshot = {
  isPremium: boolean;
  status: string;
  source: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  plan: Plan | null;
  features: string[];
  plans: Plan[];
  history: Array<{ id: string; action: string; reason: string | null; createdAt: string }>;
  accessRequest: { id: string; status: 'PENDING' | 'APPROVED' | 'DENIED'; reason: string | null; decisionReason: string | null; createdAt: string; decidedAt: string | null; plan: { name: string; slug: string; billingCycle: string } | null } | null;
};

export default function PremiumCareerHubPage() {
  const [snapshot, setSnapshot] = useState<PremiumSnapshot | null>(null);
  const [reason, setReason] = useState('');
  const [planSlug, setPlanSlug] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void candidateApi.get<{ data: PremiumSnapshot }>('/premium')
        .then(({ data }) => setSnapshot(data))
        .catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load premium access.'))
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function requestAccess(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      await candidateApi.post('/premium/access-request', { planSlug: planSlug || undefined, reason: reason.trim() || undefined });
      const { data } = await candidateApi.get<{ data: PremiumSnapshot }>('/premium');
      setSnapshot(data);
      setMessage('Your premium access request was sent for administrator review.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to submit your request.');
    }
  }

  if (loading) return <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-muted">Loading Premium Career Hub…</div>;

  const featureLabels: Record<string, string> = {
    advanced_cv_optimization: 'Advanced CV optimization',
    enhanced_ai_application_assistance: 'Enhanced AI application assistance',
    advanced_job_matching: 'Advanced job matching',
    ai_career_assistant: 'AI career assistant',
    interview_preparation: 'Interview preparation',
    career_development_plans: 'Career development plans',
    exclusive_job_opportunities: 'Exclusive job opportunities',
    priority_job_alerts: 'Priority job alerts',
    advanced_career_analytics: 'Advanced career analytics',
    premium_career_resources: 'Premium career resources and templates',
    featured_candidate_visibility: 'Featured candidate badge and recruiter directory placement',
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <Link href="/career" className="text-sm font-semibold text-brand hover:underline">← Career workspace</Link>
      <header className="mt-3 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand">Waliin Jobs</p>
          <h1 className="mt-1 text-2xl font-bold text-ink">Premium Career Hub</h1>
          <p className="mt-1 text-sm text-muted">Membership, premium tools, and career support.</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${snapshot?.isPremium ? 'bg-green-100 text-green-800' : 'bg-surface text-muted'}`}>
          {snapshot?.isPremium ? 'Premium active' : 'Free account'}
        </span>
      </header>
      {error ? <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      {message ? <p role="status" className="mt-4 rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p> : null}

      <section className="mt-6 grid gap-4 md:grid-cols-3">
        <article className="rounded-lg border border-line p-4"><h2 className="text-xs font-bold uppercase tracking-wide text-muted">Status</h2><p className="mt-2 text-lg font-bold text-ink">{snapshot?.status ?? 'PENDING'}</p></article>
        <article className="rounded-lg border border-line p-4"><h2 className="text-xs font-bold uppercase tracking-wide text-muted">Membership source</h2><p className="mt-2 text-sm font-semibold text-ink">{snapshot?.source?.replaceAll('_', ' ') ?? 'Standard membership'}</p></article>
        <article className="rounded-lg border border-line p-4"><h2 className="text-xs font-bold uppercase tracking-wide text-muted">Expiration</h2><p className="mt-2 text-sm font-semibold text-ink">{snapshot?.expiresAt ? new Date(snapshot.expiresAt).toLocaleDateString() : 'No expiry or free access'}</p></article>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-bold text-ink">Premium features</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {Object.entries(featureLabels).map(([feature, label]) => {
            const enabled = snapshot?.features.includes(feature) ?? false;
            return <div key={feature} className={`rounded-lg border p-4 ${enabled ? 'border-brand bg-brand-light' : 'border-line'}`}><p className="text-sm font-semibold text-ink">{label}</p><p className={`mt-1 text-xs ${enabled ? 'text-brand' : 'text-muted'}`}>{enabled ? 'Included' : 'Premium access required'}</p></div>;
          })}
        </div>
      </section>

      <section className="mt-8 grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="text-lg font-bold text-ink">Available plans</h2>
          {snapshot?.plans.length ? <div className="mt-3 space-y-3">{snapshot.plans.map((plan) => (
            <button key={plan.id} type="button" onClick={() => setPlanSlug(plan.slug)} className={`w-full rounded-lg border p-4 text-left ${planSlug === plan.slug ? 'border-brand bg-brand-light' : 'border-line'}`}>
              <span className="block text-sm font-bold text-ink">{plan.name}</span>
              <span className="mt-1 block text-xs text-muted">{plan.billingCycle} · {plan.priceAmount === null ? 'Custom / not configured' : `${plan.currency} ${plan.priceAmount}`}</span>
            </button>
          ))}</div> : <p className="mt-3 text-sm text-muted">Paid plans are not configured yet. You can request administrator or promotional access.</p>}
        </div>
        <div className="space-y-4">
        {snapshot?.accessRequest ? <aside className="rounded-lg border border-line bg-surface p-4" aria-label="Latest access request"><p className="text-sm font-semibold text-ink">Latest request: {snapshot.accessRequest.status}</p>{snapshot.accessRequest.plan ? <p className="mt-1 text-xs text-muted">{snapshot.accessRequest.plan.name} · {snapshot.accessRequest.plan.billingCycle}</p> : null}{snapshot.accessRequest.decisionReason ? <p className="mt-2 text-sm text-muted">Administrator response: {snapshot.accessRequest.decisionReason}</p> : null}<p className="mt-1 text-xs text-muted">Approval records the review decision; it does not collect payment or activate a paid membership.</p></aside> : null}
        <form onSubmit={(event) => void requestAccess(event)} className="rounded-lg border border-line p-4">
          <h2 className="text-lg font-bold text-ink">Request access</h2>
          <label className="mt-3 block text-xs font-medium text-muted">Plan or access type
            <input value={planSlug} onChange={(event) => setPlanSlug(event.target.value)} maxLength={100} placeholder="Optional plan slug" className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" />
          </label>
          <label className="mt-3 block text-xs font-medium text-muted">Reason or partnership details
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} rows={4} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" />
          </label>
          <button disabled={snapshot?.accessRequest?.status === 'PENDING'} className="mt-3 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{snapshot?.accessRequest?.status === 'PENDING' ? 'Request awaiting review' : 'Submit request'}</button>
          <p className="mt-2 text-xs text-muted">This request does not activate payment or premium access.</p>
        </form>
        </div>
      </section>

      {snapshot?.history.length ? <section className="mt-8"><h2 className="text-lg font-bold text-ink">Membership history</h2><ul className="mt-3 divide-y divide-line border-y border-line">{snapshot.history.map((item) => <li key={item.id} className="py-3 text-sm"><span className="font-semibold text-ink">{item.action.replaceAll('_', ' ')}</span><span className="ml-2 text-muted">{new Date(item.createdAt).toLocaleString()}</span>{item.reason ? <p className="mt-1 text-xs text-muted">{item.reason}</p> : null}</li>)}</ul></section> : null}
    </div>
  );
}
