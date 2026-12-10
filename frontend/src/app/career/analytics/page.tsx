'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CandidateApiError, candidateApi } from '@/lib/candidateApi';
import { Spinner } from '@/components/ui/Spinner';

type Analytics = {
  generatedAt: string;
  applications: { totalTracked: number; submitted: number; drafts: number; byStatus: Record<string, number>; trackedNoResponse30Days: number };
  responses: { staffRecorded: number; ratePercent: number | null; averageDaysToFirstStaffRecordedUpdate: number | null; definition: string };
  conversions: { assessmentApplications: number; interviewApplications: number; offerApplications: number; hiredApplications: number; submittedToInterviewPercent: number | null; interviewToOfferPercent: number | null; submittedToHiredPercent: number | null };
  interviews: { total: number; upcoming: Array<{ id: string; title: string; startsAt: string; timezone: string; type: string; status: string; applicationId: string; referenceNumber: string; jobTitle: string }> };
  searchActivity: { searchesLast30Days: number; keywordSearchesLast30Days: number; latestSearchAt: string | null; dailyLast14Days: Array<{ date: string; searches: number }>; privacy: string };
  documents: { cvs: number; applicationLetters: number };
  outcomes: { verifiedPlacements: number; selfReported: number };
  recentStatusChanges: Array<{ id: string; applicationId: string; referenceNumber: string; jobTitle: string; previousStatus: string | null; status: string; occurredAt: string }>;
  recommendations: string[];
  methodology: string[];
};

function pct(value: number | null): string {
  return value === null ? '—' : `${value}%`;
}

function date(value: string): string {
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function label(value: string): string {
  return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, (letter) => letter.toUpperCase());
}

export default function CareerAnalyticsPage() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [premiumRequired, setPremiumRequired] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void candidateApi.get<{ data: Analytics }>('/impact/personal')
        .then((result) => setAnalytics(result.data))
        .catch((reason: unknown) => {
          setPremiumRequired(reason instanceof CandidateApiError && reason.status === 403);
          setError(reason instanceof Error ? reason.message : 'Application insights could not be loaded.');
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (loading) return <main className="mx-auto flex max-w-5xl justify-center px-4 py-16"><Spinner size="lg" label="Loading application insights…" /></main>;

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <Link href="/career/applications" className="text-sm font-semibold text-brand hover:underline">← My Applications</Link>
          <h1 className="mt-3 text-2xl font-bold text-ink">Application insights</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">Private progress trends from applications and interviews you track in Waliin Jobs.</p>
        </div>
        <Link href="/career/applications" className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-surface">Manage applications</Link>
      </header>

      {error ? (
        <section role="alert" className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h2 className="font-semibold text-ink">{premiumRequired ? 'Premium analytics' : 'Insights unavailable'}</h2>
          <p className="mt-2 text-sm text-muted">{premiumRequired ? 'Advanced application insights require the advanced career analytics entitlement.' : error}</p>
          {premiumRequired ? <Link href="/career/premium" className="mt-4 inline-flex rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">View Premium access</Link> : null}
        </section>
      ) : null}

      {analytics ? <>
        <section aria-label="Application summary" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Applications', analytics.applications.submitted],
            ['Tracked response', pct(analytics.responses.ratePercent)],
            ['Assessments', analytics.conversions.assessmentApplications],
            ['Interviewed', analytics.conversions.interviewApplications],
            ['Offers', analytics.conversions.offerApplications],
            ['Hired', analytics.conversions.hiredApplications],
          ].map(([title, value]) => <article key={title} className="rounded-xl border border-line bg-bg p-4"><p className="text-2xl font-bold text-ink">{value}</p><p className="mt-1 text-xs text-muted">{title}</p></article>)}
        </section>

        <section aria-label="Job search activity" className="mt-6 rounded-2xl border border-line bg-bg p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-lg font-bold text-ink">Job search activity</h2><p className="mt-1 text-xs text-muted">Searches submitted from this signed-in candidate account.</p></div>
            <p className="text-sm text-muted">Last search: {analytics.searchActivity.latestSearchAt ? date(analytics.searchActivity.latestSearchAt) : 'No searches recorded yet'}</p>
          </div>
          <dl className="mt-4 flex flex-wrap gap-6 text-sm"><div><dt className="text-muted">Searches · 30 days</dt><dd className="text-xl font-bold text-ink">{analytics.searchActivity.searchesLast30Days}</dd></div><div><dt className="text-muted">Keyword searches · 30 days</dt><dd className="text-xl font-bold text-ink">{analytics.searchActivity.keywordSearchesLast30Days}</dd></div></dl>
          <ol aria-label="Daily searches over the last 14 days" className="mt-5 flex h-20 items-end gap-1">{analytics.searchActivity.dailyLast14Days.map((item) => {
            const maximum = Math.max(1, ...analytics.searchActivity.dailyLast14Days.map((day) => day.searches));
            const height = item.searches === 0 ? 4 : Math.max(8, Math.round((item.searches / maximum) * 64));
            return <li key={item.date} title={`${item.date}: ${item.searches} searches`} aria-label={`${item.date}: ${item.searches} searches`} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"><span className="w-full max-w-8 rounded-t bg-brand" style={{ height }} /><span className="text-[9px] text-muted">{item.date.slice(8)}</span></li>;
          })}</ol>
          <p className="mt-2 text-xs text-muted">{analytics.searchActivity.privacy}</p>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <section className="rounded-2xl border border-line bg-bg p-5">
            <h2 className="text-lg font-bold text-ink">Application journey</h2>
            <p className="mt-1 text-xs text-muted">Conversion rates use your submitted applications. A dash means there is not enough data yet.</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-surface p-3"><dt className="text-xs text-muted">Submitted → interview</dt><dd className="mt-1 text-xl font-bold text-ink">{pct(analytics.conversions.submittedToInterviewPercent)}</dd></div>
              <div className="rounded-lg bg-surface p-3"><dt className="text-xs text-muted">Interview → offer</dt><dd className="mt-1 text-xl font-bold text-ink">{pct(analytics.conversions.interviewToOfferPercent)}</dd></div>
              <div className="rounded-lg bg-surface p-3"><dt className="text-xs text-muted">Submitted → hired</dt><dd className="mt-1 text-xl font-bold text-ink">{pct(analytics.conversions.submittedToHiredPercent)}</dd></div>
            </dl>
            <h3 className="mt-6 font-semibold text-ink">Current application statuses</h3>
            {analytics.applications.totalTracked ? <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{Object.entries(analytics.applications.byStatus).filter(([, count]) => count > 0).map(([status, count]) => <li key={status} className="flex justify-between rounded-md border border-line px-3 py-2 text-sm"><span>{label(status)}</span><strong>{count}</strong></li>)}</ul> : <p className="mt-2 text-sm text-muted">No applications are being tracked yet.</p>}
          </section>

          <section className="rounded-2xl border border-line bg-bg p-5">
            <h2 className="text-lg font-bold text-ink">Next steps for you</h2>
            <ul className="mt-3 space-y-3">{analytics.recommendations.map((item) => <li key={item} className="rounded-lg bg-surface p-3 text-sm text-ink">{item}</li>)}</ul>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-muted">Saved CVs</dt><dd className="font-semibold text-ink">{analytics.documents.cvs}</dd></div>
              <div><dt className="text-muted">Application letters</dt><dd className="font-semibold text-ink">{analytics.documents.applicationLetters}</dd></div>
              <div><dt className="text-muted">Verified placements</dt><dd className="font-semibold text-ink">{analytics.outcomes.verifiedPlacements}</dd></div>
              <div><dt className="text-muted">Self-reported outcomes</dt><dd className="font-semibold text-ink">{analytics.outcomes.selfReported}</dd></div>
            </dl>
          </section>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-line bg-bg p-5">
            <h2 className="text-lg font-bold text-ink">Upcoming interviews</h2>
            {analytics.interviews.upcoming.length ? <ul className="mt-3 divide-y divide-line">{analytics.interviews.upcoming.map((interview) => <li key={interview.id} className="py-3"><Link href={`/career/applications/${interview.applicationId}`} className="font-semibold text-brand hover:underline">{interview.title} · {interview.jobTitle}</Link><p className="mt-1 text-sm text-muted">{date(interview.startsAt)} ({interview.timezone}) · {label(interview.status)}</p></li>)}</ul> : <p className="mt-2 text-sm text-muted">No upcoming interviews are recorded.</p>}
          </section>
          <section className="rounded-2xl border border-line bg-bg p-5">
            <h2 className="text-lg font-bold text-ink">Recent application timeline</h2>
            {analytics.recentStatusChanges.length ? <ol className="mt-3 space-y-3">{analytics.recentStatusChanges.map((event) => <li key={event.id} className="border-l-2 border-brand pl-3"><Link href={`/career/applications/${event.applicationId}`} className="font-semibold text-brand hover:underline">{event.jobTitle}</Link><p className="text-sm text-ink">{event.previousStatus ? `${label(event.previousStatus)} → ` : ''}{label(event.status)}</p><p className="text-xs text-muted">{date(event.occurredAt)} · {event.referenceNumber}</p></li>)}</ol> : <p className="mt-2 text-sm text-muted">Status changes will appear here as your applications progress.</p>}
          </section>
        </div>

        <details className="mt-6 rounded-xl border border-line bg-surface p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">How these insights are calculated</summary>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted">{analytics.methodology.map((item) => <li key={item}>{item}</li>)}</ul>
          <p className="mt-3 text-xs text-muted">{analytics.responses.definition}</p>
          <p className="mt-2 text-xs text-muted">{analytics.responses.averageDaysToFirstStaffRecordedUpdate === null ? 'Average time to a staff-recorded response is unavailable until an update is recorded.' : `Average time to a staff-recorded response: ${analytics.responses.averageDaysToFirstStaffRecordedUpdate} days.`}</p>
          <p className="mt-2 text-xs text-muted">Job search query history is not recorded yet; this dashboard covers application and interview activity.</p>
        </details>
      </> : null}
    </main>
  );
}
