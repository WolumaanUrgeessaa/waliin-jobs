'use client';

import Link from 'next/link';
import { useState } from 'react';
import { candidateApi } from '@/lib/candidateApi';

export function CareerJobActions({ jobId }: { jobId: string }) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  async function checkMatch() {
    setChecking(true);
    setError('');
    setMessage('');
    try {
      const response = await candidateApi.get<{ data: { score: number; strengths: string[]; gaps: string[]; method: string } }>(`/profile/jobs/${jobId}/match`);
      setMessage(`Profile match: ${response.data.score}%. ${response.data.strengths[0] ?? response.data.gaps[0] ?? response.data.method}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Sign in with a candidate account to compare your profile.');
    } finally {
      setChecking(false);
    }
  }

  return <section className="mt-6 border-t border-line pt-5"><h2 className="text-sm font-bold text-ink">Your career tools</h2><div className="mt-2 flex flex-wrap items-center gap-2"><button type="button" disabled={checking} onClick={() => void checkMatch()} className="rounded-md border border-brand px-3 py-2 text-sm font-semibold text-brand disabled:opacity-50">{checking ? 'Checking…' : 'Compare my profile'}</button><Link href={`/career?jobId=${encodeURIComponent(jobId)}`} className="rounded-md border border-line px-3 py-2 text-sm font-semibold text-ink">Open career workspace</Link></div>{message ? <p role="status" className="mt-2 text-sm text-muted">{message}</p> : null}{error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}</section>;
}
