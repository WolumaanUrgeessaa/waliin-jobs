'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';

type Candidate = { id: string; isFeatured: boolean; headline: string | null; currentTitle: string | null; location: string | null; yearsExperience: number | null; portfolioUrl: string | null; skills: Array<{ name: string; level: string | null }>; careerInterests: Array<{ name: string; type: string }> };

export default function CandidateDirectoryPage() {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    candidateApi.get<{ data: Candidate[]; pagination: { totalPages: number } }>(`/candidates?page=${page}${submittedQuery ? `&q=${encodeURIComponent(submittedQuery)}` : ''}`)
      .then(({ data, pagination }) => { if (active) { setCandidates(data); setTotalPages(pagination.totalPages); } })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Candidate directory could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [submittedQuery, page]);

  function search(event: FormEvent) { event.preventDefault(); setPage(1); setSubmittedQuery(query.trim()); }

  return <main className="mx-auto max-w-5xl px-4 py-8"><header className="border-b border-line pb-5"><Link href="/jobs" className="text-sm font-semibold text-brand hover:underline">← Browse vacancies</Link><h1 className="mt-3 text-2xl font-bold text-ink">Opt-in candidate directory</h1><p className="mt-1 max-w-2xl text-sm text-muted">Discover candidates who chose to make their professional profile available. Directory profiles do not include contact details, CVs, or application history.</p></header>
    <form onSubmit={search} className="mt-5 flex gap-2"><label className="sr-only" htmlFor="candidate-search">Search candidate skills, job title, or location</label><input id="candidate-search" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={80} placeholder="Search skills, job title, or location" className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm"/><button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">Search</button></form>
    {error ? <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}{loading ? <p className="mt-6 text-sm text-muted">Loading opt-in profiles…</p> : candidates.length ? <><ul className="mt-5 grid gap-3 md:grid-cols-2">{candidates.map((candidate) => <li key={candidate.id} className="rounded-xl border border-line bg-bg p-4">{candidate.isFeatured ? <span className="mb-2 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">Featured candidate · Premium</span> : null}<h2 className="font-semibold text-ink">{candidate.headline || candidate.currentTitle || 'Professional profile'}</h2>{candidate.headline && candidate.currentTitle ? <p className="mt-1 text-sm text-muted">{candidate.currentTitle}</p> : null}<p className="mt-2 text-xs text-muted">{[candidate.location, candidate.yearsExperience === null ? null : `${candidate.yearsExperience} years’ experience`].filter(Boolean).join(' · ') || 'Location and experience not listed'}</p>{candidate.skills.length ? <p className="mt-3 text-sm text-muted"><strong className="text-ink">Skills:</strong> {candidate.skills.map((item) => item.name).join(', ')}</p> : null}{candidate.careerInterests.length ? <p className="mt-2 text-xs text-muted"><strong className="text-ink">Interests:</strong> {candidate.careerInterests.map((item) => item.name).join(', ')}</p> : null}<Link href={`/candidates/${candidate.id}`} className="mt-4 inline-flex text-sm font-semibold text-brand hover:underline">View opted-in profile →</Link></li>)}</ul><nav aria-label="Candidate directory pages" className="mt-5 flex items-center justify-between text-sm"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-lg border border-line px-3 py-2 font-semibold disabled:opacity-40">Previous</button><span className="text-muted">Page {page} of {totalPages}</span><button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} className="rounded-lg border border-line px-3 py-2 font-semibold disabled:opacity-40">Next</button></nav></> : !loading ? <p className="mt-6 rounded-xl border border-line p-5 text-sm text-muted">No opt-in profiles found{submittedQuery ? ' for that search' : ''}.</p> : null}
    <p className="mt-6 text-xs text-muted">Candidate visibility is voluntary and can be withdrawn. Featured labels and visibility do not guarantee hiring or override employer eligibility criteria.</p></main>;
}
