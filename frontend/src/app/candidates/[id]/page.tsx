'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';

type Profile = { id: string; headline: string | null; summary: string | null; currentTitle: string | null; location: string | null; yearsExperience: number | null; portfolioUrl: string | null; skills: Array<{ name: string; level: string | null }>; careerInterests: Array<{ name: string; type: string }>; workExperiences: Array<{ title: string; employer: string; location: string | null; description: string | null; startDate: string | null; endDate: string | null; isCurrent: boolean }>; educations: Array<{ qualification: string | null; fieldOfStudy: string | null; institution: string; startDate: string | null; endDate: string | null }>; certifications: Array<{ name: string; issuer: string | null; issuedAt: string | null }>; projects: Array<{ name: string; description: string | null; url: string | null }> };

export default function PublicCandidateProfilePage() {
  const params = useParams<{ id: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    candidateApi.get<{ data: Profile }>(`/candidates/${encodeURIComponent(params.id)}`)
      .then(({ data }) => { if (active) setProfile(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'This opt-in profile is unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params.id]);

  if (loading) return <main className="mx-auto max-w-4xl px-4 py-12 text-sm text-muted">Loading opted-in profile…</main>;
  if (!profile) return <main className="mx-auto max-w-4xl px-4 py-12"><p role="alert" className="text-sm text-muted">{error || 'This candidate profile is not available.'}</p><Link href="/candidates" className="mt-4 inline-block text-sm font-semibold text-brand">← Candidate directory</Link></main>;

  const section = (title: string, children: React.ReactNode) => <section className="mt-6 rounded-xl border border-line bg-bg p-5"><h2 className="text-lg font-bold text-ink">{title}</h2>{children}</section>;
  return <main className="mx-auto max-w-4xl px-4 py-8"><Link href="/candidates" className="text-sm font-semibold text-brand hover:underline">← Candidate directory</Link><header className="mt-4 rounded-2xl border border-line bg-bg p-6"><p className="text-xs font-bold uppercase tracking-wide text-brand">Opt-in public profile</p><h1 className="mt-2 text-2xl font-bold text-ink">{profile.headline || profile.currentTitle || 'Professional profile'}</h1>{profile.headline && profile.currentTitle ? <p className="mt-1 text-muted">{profile.currentTitle}</p> : null}<p className="mt-3 text-sm text-muted">{[profile.location, profile.yearsExperience === null ? null : `${profile.yearsExperience} years’ experience`].filter(Boolean).join(' · ')}</p>{profile.portfolioUrl ? <a href={profile.portfolioUrl} target="_blank" rel="noopener noreferrer external" className="mt-4 inline-block text-sm font-semibold text-brand hover:underline">Open portfolio ↗</a> : null}<p className="mt-4 rounded-lg bg-surface p-3 text-xs text-muted">This person opted into recruiter discovery. No contact details, CVs, application records, or AI activity are shown. Featured placement does not imply hiring eligibility or guarantee employment.</p></header>
    {profile.summary ? section('Professional summary', <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">{profile.summary}</p>) : null}
    {profile.skills.length ? section('Skills', <ul className="mt-3 flex flex-wrap gap-2">{profile.skills.map((item) => <li key={item.name} className="rounded-full bg-surface px-3 py-1 text-sm text-ink">{item.name}{item.level ? ` · ${item.level}` : ''}</li>)}</ul>) : null}
    {profile.careerInterests.length ? section('Career interests', <ul className="mt-3 flex flex-wrap gap-2">{profile.careerInterests.map((item) => <li key={`${item.type}-${item.name}`} className="rounded-full bg-surface px-3 py-1 text-sm text-ink">{item.name}</li>)}</ul>) : null}
    {profile.workExperiences.length ? section('Work experience', <ul className="mt-3 space-y-4">{profile.workExperiences.map((item, index) => <li key={`${item.title}-${item.employer}-${index}`}><h3 className="font-semibold text-ink">{item.title} · {item.employer}</h3><p className="mt-1 text-xs text-muted">{[item.location, item.startDate ? new Date(item.startDate).getFullYear() : null, item.isCurrent ? 'Present' : item.endDate ? new Date(item.endDate).getFullYear() : null].filter(Boolean).join(' · ')}</p>{item.description ? <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{item.description}</p> : null}</li>)}</ul>) : null}
    {profile.educations.length ? section('Education', <ul className="mt-3 space-y-3">{profile.educations.map((item, index) => <li key={`${item.institution}-${index}`}><h3 className="font-semibold text-ink">{item.qualification || item.fieldOfStudy || 'Education'} · {item.institution}</h3>{item.fieldOfStudy && item.qualification ? <p className="text-sm text-muted">{item.fieldOfStudy}</p> : null}</li>)}</ul>) : null}
    {profile.certifications.length ? section('Certifications', <ul className="mt-3 space-y-2">{profile.certifications.map((item, index) => <li key={`${item.name}-${index}`} className="text-sm text-ink">{item.name}{item.issuer ? ` · ${item.issuer}` : ''}</li>)}</ul>) : null}
    {profile.projects.length ? section('Projects', <ul className="mt-3 space-y-3">{profile.projects.map((item, index) => <li key={`${item.name}-${index}`}><h3 className="font-semibold text-ink">{item.name}</h3>{item.description ? <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{item.description}</p> : null}{item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer external" className="mt-1 inline-block text-sm text-brand hover:underline">View project ↗</a> : null}</li>)}</ul>) : null}
  </main>;
}
