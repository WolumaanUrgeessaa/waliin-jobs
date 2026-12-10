'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';

type Portfolio = {
  name: string | null;
  headline: string | null;
  summary: string | null;
  currentTitle: string | null;
  location: string | null;
  yearsExperience: number | null;
  portfolioUrl: string | null;
  skills: Array<{ name: string; level: string | null }>;
  workExperiences: Array<{ title: string; employer: string; location: string | null; description: string | null; startDate: string | null; endDate: string | null; isCurrent: boolean }>;
  educations: Array<{ qualification: string | null; fieldOfStudy: string | null; institution: string; startDate: string | null; endDate: string | null; details: string | null }>;
  certifications: Array<{ name: string; issuer: string | null; credentialUrl: string | null; issuedAt: string | null; expiresAt: string | null }>;
  projects: Array<{ name: string; description: string | null; url: string | null; startDate: string | null; endDate: string | null }>;
  achievements: Array<{ title: string; description: string | null; achievedAt: string | null }>;
  languages: Array<{ name: string; level: string | null }>;
};

function displayDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
}

function section(title: string, children: React.ReactNode) {
  return <section className="mt-6 rounded-2xl border border-line bg-bg p-5"><h2 className="text-lg font-bold text-ink">{title}</h2>{children}</section>;
}

export default function PublicPortfolioPage() {
  const params = useParams<{ slug: string }>();
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    candidateApi.get<{ data: Portfolio }>(`/portfolio/${encodeURIComponent(params.slug)}`)
      .then(({ data }) => { if (active) setPortfolio(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'This portfolio is unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params.slug]);

  if (loading) return <main className="mx-auto max-w-4xl px-4 py-12 text-sm text-muted">Loading professional portfolio…</main>;
  if (!portfolio) return <main className="mx-auto max-w-4xl px-4 py-12"><p role="alert" className="text-sm text-muted">{error || 'This portfolio is private or unavailable.'}</p><Link href="/" className="mt-4 inline-block text-sm font-semibold text-brand">← Waliin Jobs</Link></main>;

  const meta = [portfolio.currentTitle, portfolio.location, portfolio.yearsExperience === null ? null : `${portfolio.yearsExperience} years’ experience`].filter(Boolean).join(' · ');
  return <main className="mx-auto max-w-4xl px-4 py-8">
    <header className="rounded-2xl border border-line bg-bg p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-wide text-brand">Professional portfolio</p>
      <h1 className="mt-2 text-3xl font-bold text-ink">{portfolio.name || 'Professional profile'}</h1>
      {portfolio.headline ? <p className="mt-2 text-lg text-muted">{portfolio.headline}</p> : null}
      {meta ? <p className="mt-3 text-sm text-muted">{meta}</p> : null}
      {portfolio.portfolioUrl ? <a href={portfolio.portfolioUrl} target="_blank" rel="noopener noreferrer external" className="mt-4 inline-flex rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">Personal website ↗</a> : null}
    </header>

    {portfolio.summary ? section('About', <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted">{portfolio.summary}</p>) : null}
    {portfolio.skills.length ? section('Skills', <ul className="mt-3 flex flex-wrap gap-2">{portfolio.skills.map((item, index) => <li key={`${item.name}-${index}`} className="rounded-full bg-surface px-3 py-1 text-sm text-ink">{item.name}{item.level ? ` · ${item.level}` : ''}</li>)}</ul>) : null}
    {portfolio.projects.length ? section('Projects & work samples', <ul className="mt-4 space-y-4">{portfolio.projects.map((item, index) => <li key={`${item.name}-${index}`} className="border-b border-line pb-4 last:border-0 last:pb-0"><h3 className="font-semibold text-ink">{item.name}</h3><p className="mt-1 text-xs text-muted">{[displayDate(item.startDate), displayDate(item.endDate)].filter(Boolean).join(' – ')}</p>{item.description ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">{item.description}</p> : null}{item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer external" className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">View work sample ↗</a> : null}</li>)}</ul>) : null}
    {portfolio.workExperiences.length ? section('Experience', <ul className="mt-4 space-y-5">{portfolio.workExperiences.map((item, index) => <li key={`${item.title}-${item.employer}-${index}`}><h3 className="font-semibold text-ink">{item.title}{item.employer ? ` · ${item.employer}` : ''}</h3><p className="mt-1 text-xs text-muted">{[item.location, displayDate(item.startDate), item.isCurrent ? 'Present' : displayDate(item.endDate)].filter(Boolean).join(' · ')}</p>{item.description ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">{item.description}</p> : null}</li>)}</ul>) : null}
    {portfolio.educations.length ? section('Education', <ul className="mt-4 space-y-4">{portfolio.educations.map((item, index) => <li key={`${item.institution}-${index}`}><h3 className="font-semibold text-ink">{item.qualification || item.fieldOfStudy || 'Education'} · {item.institution}</h3>{item.fieldOfStudy && item.qualification ? <p className="text-sm text-muted">{item.fieldOfStudy}</p> : null}{item.details ? <p className="mt-1 text-sm text-muted">{item.details}</p> : null}</li>)}</ul>) : null}
    {portfolio.certifications.length ? section('Certifications', <ul className="mt-4 space-y-3">{portfolio.certifications.map((item, index) => <li key={`${item.name}-${index}`}><h3 className="font-semibold text-ink">{item.name}</h3><p className="mt-1 text-sm text-muted">{[item.issuer, displayDate(item.issuedAt), item.expiresAt ? `Expires ${displayDate(item.expiresAt)}` : null].filter(Boolean).join(' · ')}</p>{item.credentialUrl ? <a href={item.credentialUrl} target="_blank" rel="noopener noreferrer external" className="mt-1 inline-block text-sm text-brand hover:underline">View credential ↗</a> : null}</li>)}</ul>) : null}
    {portfolio.achievements.length ? section('Achievements', <ul className="mt-4 space-y-3">{portfolio.achievements.map((item, index) => <li key={`${item.title}-${index}`}><h3 className="font-semibold text-ink">{item.title}</h3>{displayDate(item.achievedAt) ? <p className="mt-1 text-xs text-muted">{displayDate(item.achievedAt)}</p> : null}{item.description ? <p className="mt-2 text-sm text-muted">{item.description}</p> : null}</li>)}</ul>) : null}
    {portfolio.languages.length ? section('Languages', <ul className="mt-3 flex flex-wrap gap-2">{portfolio.languages.map((item, index) => <li key={`${item.name}-${index}`} className="rounded-full bg-surface px-3 py-1 text-sm text-ink">{item.name}{item.level ? ` · ${item.level}` : ''}</li>)}</ul>) : null}
    <p className="mt-8 rounded-xl bg-surface p-4 text-xs text-muted">This portfolio is shared by its owner. Contact details and private account records are not included.</p>
  </main>;
}
