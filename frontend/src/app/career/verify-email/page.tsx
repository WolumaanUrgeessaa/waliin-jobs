'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { candidateApi } from '@/lib/candidateApi';

type VerifyState = 'ready' | 'verifying' | 'verified' | 'approval-pending' | 'invalid';

export default function VerifyEmailPage() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<VerifyState>('ready');
  const [message, setMessage] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const prefilledEmail = params.get('email');
    let active = true;
    const timers: number[] = [];
    if (prefilledEmail) {
      timers.push(window.setTimeout(() => { if (active) setEmail(prefilledEmail); }, 0));
    }
    if (token) {
      timers.push(window.setTimeout(() => {
        if (!active) return;
        setState('verifying');
        void candidateApi.post<{ data: { verified: boolean; awaitingApproval: boolean } }>(
          '/admin/auth/candidate/verify-email', { token },
        ).then((result) => {
          if (!active) return;
          setState(result.data.awaitingApproval ? 'approval-pending' : 'verified');
        }).catch((error: unknown) => {
          if (!active) return;
          setState('invalid');
          setVerifyError(error instanceof Error ? error.message : 'This verification link is invalid or expired.');
        });
      }, 0));
    }
    return () => {
      active = false;
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  async function resend(e: React.FormEvent) {
    e.preventDefault();
    setResending(true);
    setMessage('');
    try {
      const response = await candidateApi.post<{ message: string }>(
        '/admin/auth/candidate/resend-verification', { email },
      );
      setMessage(response.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to request a verification email.');
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-lg items-center px-4 py-12">
      <section className="w-full rounded-2xl border border-line bg-bg p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-ink">Email verification</h1>
        {state === 'verifying' ? <p className="mt-3 text-sm text-muted">Verifying your secure link…</p> : null}
        {state === 'ready' ? (
          <>
            <p className="mt-2 text-sm text-muted">Open the verification link sent to your email. If it has expired or did not arrive, request another link below.</p>
            <form onSubmit={(event) => void resend(event)} className="mt-6 space-y-4">
              <FormField label="Email address" htmlFor="verify-email-address" required>
                <Input id="verify-email-address" type="email" autoComplete="email" required value={email}
                  onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
              </FormField>
              <Button type="submit" loading={resending} size="lg" className="w-full">Send a new verification link</Button>
            </form>
            {message ? <p role="status" className="mt-4 text-sm text-muted">{message}</p> : null}
          </>
        ) : null}
        {state === 'verified' ? (
          <div role="status" className="mt-4">
            <p className="text-sm text-muted">Your email has been verified. Your account is ready.</p>
            <Link href="/career/login" className="mt-4 inline-block font-semibold text-brand hover:underline">Continue to sign in</Link>
          </div>
        ) : null}
        {state === 'approval-pending' ? (
          <div role="status" className="mt-4">
            <p className="text-sm text-muted">Your email is verified. Your account is awaiting administrator approval before you can sign in.</p>
          </div>
        ) : null}
        {state === 'invalid' ? (
          <div role="alert" className="mt-4">
            <p className="text-sm text-danger">{verifyError || 'This verification link is invalid or expired.'}</p>
            <p className="mt-2 text-sm text-muted">You can request a new verification link if the account requires verification.</p>
            <form onSubmit={(event) => void resend(event)} className="mt-5 space-y-4">
              <FormField label="Email address" htmlFor="verify-resend-email" required>
                <Input id="verify-resend-email" type="email" autoComplete="email" required value={email}
                  onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
              </FormField>
              <Button type="submit" loading={resending} className="w-full">Send a new verification link</Button>
            </form>
            {message ? <p role="status" className="mt-3 text-sm text-muted">{message}</p> : null}
          </div>
        ) : null}
        <p className="mt-6 text-sm text-muted"><Link href="/career/login" className="font-semibold text-brand hover:underline">Back to sign in</Link></p>
      </section>
    </main>
  );
}
