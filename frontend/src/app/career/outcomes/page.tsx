'use client';

import { useEffect, useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';
import { toast } from '@/lib/toast';

type Outcome = { id: string; employerName: string; jobTitle: string; employmentType: string; startedAt: string; endedAt: string | null; discoverySource: string; privateNotes: string | null; applicationId: string | null; attribution: string; verificationStatus: string; decisionReason: string | null; events: Array<{ id: string; action: string; reason: string | null; createdAt: string }> };
type ApplicationOption = { id: string; referenceNumber: string; applicationType: string; status: string; job: { title: string; employerName: string | null } };

export default function EmploymentOutcomesPage() {
  const [items, setItems] = useState<Outcome[]>([]);
  const [applications, setApplications] = useState<ApplicationOption[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [employerName, setEmployerName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [employmentType, setEmploymentType] = useState('FULL_TIME');
  const [startedAt, setStartedAt] = useState('');
  const [discoverySource, setDiscoverySource] = useState('');
  const [privateNotes, setPrivateNotes] = useState('');
  const [applicationId, setApplicationId] = useState('');

  async function load() {
    try {
      const [result, applicationResult] = await Promise.all([
        candidateApi.get<{ data: Outcome[] }>('/employment-outcomes'),
        candidateApi.get<{ data: ApplicationOption[] }>('/applications?page=1&pageSize=50'),
      ]);
      setItems(result.data); setApplications(applicationResult.data);
    }
    catch (error) { toast.error('Employment reports could not be loaded', error instanceof Error ? error.message : undefined); }
    finally { setLoading(false); }
  }
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      const payload = { employerName, jobTitle, employmentType, startedAt, discoverySource, privateNotes: privateNotes || undefined, applicationId: applicationId || null };
      if (editingId) {
        await candidateApi.patch(`/employment-outcomes/${editingId}`, payload);
        toast.success('Employment report updated', 'The report remains unverified until an administrator reviews it.');
      } else {
        await candidateApi.post('/employment-outcomes', payload);
        toast.success('Employment report submitted', 'It is a self-report until an administrator verifies it.');
      }
      setEditingId(null); setEmployerName(''); setJobTitle(''); setStartedAt(''); setDiscoverySource(''); setPrivateNotes(''); setApplicationId('');
      await load();
    } catch (error) { toast.error('Employment report could not be saved', error instanceof Error ? error.message : undefined); }
    finally { setBusy(false); }
  }

  function edit(item: Outcome) {
    setEditingId(item.id); setEmployerName(item.employerName); setJobTitle(item.jobTitle); setEmploymentType(item.employmentType);
    setStartedAt(new Date(item.startedAt).toISOString().slice(0, 10)); setDiscoverySource(item.discoverySource); setPrivateNotes(item.privateNotes ?? ''); setApplicationId(item.applicationId ?? '');
  }

  return <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
    <header><h1 className="text-2xl font-bold text-ink">Employment outcomes</h1><p className="mt-1 text-sm text-muted">Report employment to help Waliin measure career outcomes. A self-report is not counted as a verified hire.</p></header>
    <form onSubmit={(event) => void submit(event)} className="grid gap-4 rounded-lg border border-line p-4 sm:grid-cols-2">
      <label className="text-sm text-muted">Employer<input required maxLength={200} value={employerName} onChange={(event) => setEmployerName(event.target.value)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-ink" /></label>
      <label className="text-sm text-muted">Job title<input required maxLength={200} value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-ink" /></label>
      <label className="text-sm text-muted">Employment type<select value={employmentType} onChange={(event) => setEmploymentType(event.target.value)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-ink">{['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'SELF_EMPLOYED', 'OTHER'].map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label>
      <label className="text-sm text-muted">Start date<input required type="date" max={new Date().toISOString().slice(0, 10)} value={startedAt} onChange={(event) => setStartedAt(event.target.value)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-ink" /></label>
      <label className="text-sm text-muted sm:col-span-2">How did you find this opportunity?<input required maxLength={300} value={discoverySource} onChange={(event) => setDiscoverySource(event.target.value)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-ink" /></label>
      <label className="text-sm text-muted sm:col-span-2">Link a tracked application (optional)<select value={applicationId} onChange={(event) => setApplicationId(event.target.value)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-ink"><option value="">No linked application</option>{applications.map((application) => <option key={application.id} value={application.id}>{application.job.title} · {application.applicationType} · {application.referenceNumber}</option>)}</select></label>
      <label className="text-sm text-muted sm:col-span-2">Private notes<textarea maxLength={4000} value={privateNotes} onChange={(event) => setPrivateNotes(event.target.value)} rows={3} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-ink" /></label>
      <div className="flex gap-2 sm:col-span-2"><button disabled={busy} className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : editingId ? 'Save report' : 'Report employment'}</button>{editingId ? <button type="button" onClick={() => { setEditingId(null); setEmployerName(''); setJobTitle(''); setStartedAt(''); setDiscoverySource(''); setPrivateNotes(''); setApplicationId(''); }} className="rounded-md border border-line px-4 py-2 text-sm">Cancel edit</button> : null}</div>
    </form>
    <section><h2 className="text-lg font-bold text-ink">Your reports</h2>{loading ? <p className="mt-3 text-sm text-muted">Loading reports…</p> : items.length === 0 ? <p className="mt-3 rounded-lg border border-dashed border-line p-6 text-sm text-muted">You have not reported an employment outcome.</p> : <div className="mt-3 divide-y divide-line border-y border-line">{items.map((item) => <article key={item.id} className="py-4"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-semibold text-ink">{item.jobTitle} · {item.employerName}</h3><p className="text-xs text-muted">{item.employmentType.replaceAll('_', ' ')} · started {new Date(item.startedAt).toLocaleDateString()} · {item.attribution.replaceAll('_', ' ')}</p></div><div className="flex items-start gap-2"><span className="h-fit rounded-full bg-surface px-3 py-1 text-xs font-semibold">{item.verificationStatus.replaceAll('_', ' ')}</span>{['SELF_REPORTED', 'REJECTED'].includes(item.verificationStatus) ? <button type="button" onClick={() => edit(item)} className="rounded border border-line px-2 py-1 text-xs font-semibold text-brand">Edit</button> : null}</div></div>{item.decisionReason ? <p className="mt-2 text-sm text-muted">Review: {item.decisionReason}</p> : null}<details className="mt-2 text-xs text-muted"><summary className="cursor-pointer font-semibold">Verification history ({item.events.length})</summary><ul className="mt-2 space-y-1">{item.events.map((event) => <li key={event.id}>{new Date(event.createdAt).toLocaleString()} · {event.action.replaceAll('_', ' ')}{event.reason ? ` · ${event.reason}` : ''}</li>)}</ul></details></article>)}</div>}</section>
  </main>;
}
