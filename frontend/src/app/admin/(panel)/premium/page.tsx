'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

type Candidate = { id: string; name: string | null; email: string; isActive: boolean; memberships: Array<{ status: string; source: string; startsAt: string; expiresAt: string | null; plan: { name: string } | null }>; premiumWhitelistEntries: Array<{ revokedAt: string | null; expiresAt: string | null }>; history: Array<{ id: string; action: string; reason: string | null; createdAt: string; actor: { name: string | null; email: string } | null }> };
type Plan = { id: string; name: string; slug: string; billingCycle: 'MONTHLY' | 'ANNUAL'; priceAmount: number | null; currency: string; isActive: boolean; features: string[] };
type AccessRequest = { id: string; reason: string | null; status: string; createdAt: string; user: { id: string; name: string | null; email: string; isActive: boolean }; plan: { name: string; billingCycle: string; priceAmount: number | null; currency: string } | null };
const featureOptions = [
  ['advanced_cv_optimization', 'Advanced CV optimization'], ['enhanced_ai_application_assistance', 'Enhanced AI application assistance'],
  ['advanced_job_matching', 'Advanced job matching'], ['ai_career_assistant', 'AI career assistant'],
  ['interview_preparation', 'Interview preparation'], ['career_development_plans', 'Career development plans'],
  ['exclusive_job_opportunities', 'Exclusive job opportunities'], ['priority_job_alerts', 'Priority job alerts'],
  ['advanced_career_analytics', 'Advanced career analytics'], ['premium_career_resources', 'Premium career resources'],
] as const;

export default function PremiumAdminPage() {
  const [query, setQuery] = useState('');
  const [membershipStatus, setMembershipStatus] = useState('');
  const [membershipSource, setMembershipSource] = useState('');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState('');
  const [source, setSource] = useState<'ADMIN_WHITELIST' | 'PROMOTIONAL'>('ADMIN_WHITELIST');
  const [reason, setReason] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState('');
  const [planSlug, setPlanSlug] = useState('');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [priceAmount, setPriceAmount] = useState('');
  const [currency, setCurrency] = useState('ETB');
  const [planActive, setPlanActive] = useState(false);
  const [planFeatures, setPlanFeatures] = useState<string[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [reviewReason, setReviewReason] = useState('');

  const load = useCallback(async (search = '') => {
    try {
      const params = new URLSearchParams({ q: search, pageSize: '50' });
      if (membershipStatus) params.set('status', membershipStatus);
      if (membershipSource) params.set('source', membershipSource);
      const { data } = await adminApi.get<{ data: Candidate[] }>(`/api/v1/admin/premium/candidates?${params}`);
      setCandidates(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load candidates.');
    }
  }, [membershipStatus, membershipSource]);

  async function loadPlans() {
    try {
      const result = await adminApi.get<{ data: Plan[] }>('/api/v1/admin/premium/plans');
      setPlans(result.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load membership plans.');
    }
  }

  async function loadAccessRequests() {
    try {
      const result = await adminApi.get<{ data: AccessRequest[] }>('/api/v1/admin/premium/access-requests?status=PENDING&pageSize=50');
      setAccessRequests(result.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load access requests.');
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    const plansTimer = window.setTimeout(() => void loadPlans(), 0);
    const requestsTimer = window.setTimeout(() => void loadAccessRequests(), 0);
    return () => { window.clearTimeout(timer); window.clearTimeout(plansTimer); window.clearTimeout(requestsTimer); };
  }, [load]);

  async function decideAccessRequest(id: string, decision: 'APPROVED' | 'DENIED') {
    if (!reviewReason.trim()) { setError('Enter a review reason before deciding an access request.'); return; }
    setError(''); setMessage('');
    try {
      await adminApi.post(`/api/v1/admin/premium/access-requests/${id}/decision`, { decision, reason: reviewReason.trim() });
      setMessage(`Access request ${decision.toLowerCase()}. The candidate will see the decision in their Premium Career Hub.`);
      await loadAccessRequests();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to decide this access request.');
    }
  }

  function editPlan(plan: Plan) {
    setEditingPlanId(plan.id); setPlanName(plan.name); setPlanSlug(plan.slug);
    setBillingCycle(plan.billingCycle); setPriceAmount(plan.priceAmount === null ? '' : String(plan.priceAmount));
    setCurrency(plan.currency); setPlanActive(plan.isActive); setPlanFeatures(plan.features);
  }

  async function savePlan(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    if (planFeatures.length === 0) { setError('Select at least one premium feature for this plan.'); return; }
    const payload = { name: planName.trim(), slug: planSlug.trim(), billingCycle, priceAmount: priceAmount === '' ? null : Number(priceAmount), currency, isActive: planActive, features: planFeatures };
    try {
      if (editingPlanId) await adminApi.patch(`/api/v1/admin/premium/plans/${editingPlanId}`, payload);
      else await adminApi.post('/api/v1/admin/premium/plans', payload);
      setMessage(editingPlanId ? 'Membership plan updated.' : 'Membership plan created.');
      setEditingPlanId(null); setPlanName(''); setPlanSlug(''); setPriceAmount(''); setPlanFeatures([]); setPlanActive(false);
      await loadPlans();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save membership plan.');
    }
  }

  async function grant(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      await adminApi.post('/api/v1/admin/premium/grants', { userId: selected, source, reason, campaignName: campaignName || undefined, expiresAt: expiresAt || undefined });
      setMessage('Premium access granted.');
      await load(query);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to grant premium access.');
    }
  }

  async function changeStatus(userId: string, action: 'suspend' | 'cancel' | 'revoke') {
    if (!reason.trim()) { setError('A reason is required for membership changes.'); return; }
    setError('');
    try {
      await adminApi.post(`/api/v1/admin/premium/${userId}/${action}`, { reason });
      setMessage(`Membership ${action === 'suspend' ? 'suspended' : action === 'cancel' ? 'cancelled' : 'revoked'}.`);
      await load(query);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update membership.');
    }
  }

  return (
    <div className="space-y-6">
      <header><h1 className="text-2xl font-bold text-ink">Premium memberships</h1><p className="mt-1 text-sm text-muted">Whitelist and promotional access. Paid activation stays disabled until payment verification is integrated.</p></header>
      {error ? <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      {message ? <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p> : null}
      <section className="space-y-4 rounded-lg border border-line p-4">
        <div><h2 className="text-lg font-bold text-ink">Membership plans</h2><p className="text-sm text-muted">Configure monthly or annual plans and feature entitlements. Prices are informational; paid activation is not connected to a payment provider.</p></div>
        <div className="divide-y divide-line border-y border-line">{plans.map((plan) => <div key={plan.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold text-ink">{plan.name} · {plan.billingCycle}</p><p className="text-xs text-muted">{plan.isActive ? 'Available' : 'Inactive'} · {plan.priceAmount === null ? 'Price not configured' : `${plan.currency} ${plan.priceAmount}`} · {plan.features.length} features</p></div><button type="button" onClick={() => editPlan(plan)} className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold">Edit plan</button></div>)}</div>
        <form onSubmit={(event) => void savePlan(event)} className="grid gap-3 md:grid-cols-2">
          <label className="text-xs font-medium text-muted">Plan name<input required value={planName} onChange={(event) => setPlanName(event.target.value)} maxLength={100} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Plan slug<input required value={planSlug} onChange={(event) => setPlanSlug(event.target.value)} maxLength={100} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label>
          <label className="text-xs font-medium text-muted">Billing cycle<select value={billingCycle} onChange={(event) => setBillingCycle(event.target.value as 'MONTHLY' | 'ANNUAL')} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink"><option value="MONTHLY">Monthly</option><option value="ANNUAL">Annual</option></select></label>
          <div className="grid grid-cols-[1fr_100px] gap-2"><label className="text-xs font-medium text-muted">Price amount<input type="number" min="0" step="1" value={priceAmount} onChange={(event) => setPriceAmount(event.target.value)} placeholder="Not configured" className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label><label className="text-xs font-medium text-muted">Currency<input value={currency} onChange={(event) => setCurrency(event.target.value)} maxLength={3} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label></div>
          <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={planActive} onChange={(event) => setPlanActive(event.target.checked)} />Show this plan to candidates</label>
          <fieldset className="grid gap-2 sm:grid-cols-2 md:col-span-2"><legend className="mb-2 text-xs font-medium text-muted">Included premium features</legend>{featureOptions.map(([value, label]) => <label key={value} className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={planFeatures.includes(value)} onChange={(event) => setPlanFeatures((current) => event.target.checked ? [...current, value] : current.filter((item) => item !== value))} />{label}</label>)}</fieldset>
          <div className="flex gap-2 md:col-span-2"><button className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white">{editingPlanId ? 'Save plan' : 'Create plan'}</button>{editingPlanId ? <button type="button" onClick={() => { setEditingPlanId(null); setPlanName(''); setPlanSlug(''); setPriceAmount(''); setPlanFeatures([]); setPlanActive(false); }} className="rounded-md border border-line px-4 py-2 text-sm">Cancel edit</button> : null}</div>
        </form>
      </section>
      <section className="rounded-lg border border-line p-4">
        <h2 className="text-lg font-bold text-ink">Access requests awaiting review</h2>
        <p className="mt-1 text-sm text-muted">Record a reason for each decision. Approval is a review outcome and does not bypass payment verification.</p>
        <label className="mt-3 block max-w-xl text-xs font-medium text-muted">Review reason<textarea value={reviewReason} onChange={(event) => setReviewReason(event.target.value)} maxLength={1000} rows={2} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label>
        {accessRequests.length === 0 ? <p className="mt-3 text-sm text-muted">No pending requests.</p> : <div className="mt-3 divide-y divide-line border-y border-line">{accessRequests.map((request) => <article key={request.id} className="flex flex-wrap items-center justify-between gap-4 py-3"><div><p className="font-semibold text-ink">{request.user.name ?? request.user.email} · {request.user.email}</p><p className="text-xs text-muted">{request.plan ? `${request.plan.name} · ${request.plan.billingCycle}` : 'Complimentary / general access'} · {new Date(request.createdAt).toLocaleString()}</p>{request.reason ? <p className="mt-1 text-sm text-muted">{request.reason}</p> : null}</div><div className="flex gap-2"><button type="button" onClick={() => void decideAccessRequest(request.id, 'APPROVED')} className="rounded-md border border-green-300 px-3 py-1.5 text-xs font-semibold text-green-800">Approve</button><button type="button" onClick={() => void decideAccessRequest(request.id, 'DENIED')} className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700">Deny</button></div></article>)}</div>}
      </section>
      <div className="flex flex-wrap gap-2"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search candidate name or email" className="min-w-48 flex-1 rounded-md border border-line px-3 py-2 text-sm" /><select value={membershipStatus} onChange={(event) => setMembershipStatus(event.target.value)} className="rounded-md border border-line px-3 py-2 text-sm"><option value="">All statuses</option>{['PENDING', 'ACTIVE', 'EXPIRED', 'SUSPENDED', 'REVOKED', 'CANCELLED'].map((value) => <option key={value}>{value}</option>)}</select><select value={membershipSource} onChange={(event) => setMembershipSource(event.target.value)} className="rounded-md border border-line px-3 py-2 text-sm"><option value="">All sources</option>{['ADMIN_WHITELIST', 'PROMOTIONAL', 'PAID'].map((value) => <option key={value}>{value}</option>)}</select><button type="button" onClick={() => void load(query)} className="rounded-md border border-brand px-4 py-2 text-sm font-semibold text-brand">Search</button></div>
      <form onSubmit={(event) => void grant(event)} className="grid gap-3 rounded-lg border border-line p-4 md:grid-cols-2">
        <label className="text-xs font-medium text-muted">Candidate<select required value={selected} onChange={(event) => setSelected(event.target.value)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink"><option value="">Select candidate</option>{candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name ?? candidate.email} · {candidate.email}</option>)}</select></label>
        <label className="text-xs font-medium text-muted">Access source<select value={source} onChange={(event) => setSource(event.target.value as typeof source)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink"><option value="ADMIN_WHITELIST">Administrator whitelist</option><option value="PROMOTIONAL">Promotional / complimentary</option></select></label>
        <label className="text-xs font-medium text-muted">Reason<textarea required value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} rows={3} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-muted">Campaign / partnership<input value={campaignName} onChange={(event) => setCampaignName(event.target.value)} maxLength={200} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label><label className="text-xs font-medium text-muted">Expiry date<input type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label></div>
        <button className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white md:col-span-2">Grant premium access</button>
      </form>
      <section><h2 className="text-lg font-bold text-ink">Candidates</h2><div className="mt-3 divide-y divide-line border-y border-line">{candidates.map((candidate) => {
        const membership = candidate.memberships[0];
        const whitelist = candidate.premiumWhitelistEntries[0];
        return <article key={candidate.id} className="flex flex-wrap items-start justify-between gap-3 py-3"><div><p className="text-sm font-semibold text-ink">{candidate.name ?? candidate.email}</p><p className="text-xs text-muted">{candidate.email} · {membership?.status ?? (whitelist && !whitelist.revokedAt ? 'WHITELISTED' : 'FREE')}{membership?.plan ? ` · ${membership.plan.name}` : ''}{membership?.expiresAt ? ` · expires ${new Date(membership.expiresAt).toLocaleDateString()}` : ''}</p>{candidate.history.length ? <details className="mt-2"><summary className="cursor-pointer text-xs font-semibold text-brand">Membership history ({candidate.history.length})</summary><ul className="mt-2 space-y-1">{candidate.history.map((entry) => <li key={entry.id} className="text-xs text-muted">{entry.action.replaceAll('_', ' ')} · {new Date(entry.createdAt).toLocaleString()}{entry.actor ? ` · ${entry.actor.name ?? entry.actor.email}` : ''}{entry.reason ? ` · ${entry.reason}` : ''}</li>)}</ul></details> : null}</div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setSelected(candidate.id)} className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold">Select</button>{membership ? <><button type="button" onClick={() => void changeStatus(candidate.id, 'suspend')} className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold">Suspend</button><button type="button" onClick={() => void changeStatus(candidate.id, 'cancel')} className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold">Cancel</button><button type="button" onClick={() => void changeStatus(candidate.id, 'revoke')} className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700">Revoke</button></> : null}</div></article>;
      })}</div></section>
    </div>
  );
}
