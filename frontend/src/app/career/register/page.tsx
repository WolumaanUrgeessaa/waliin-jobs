'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SocialLoginButton } from '@/components/ui/SocialLoginButton';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { usePublicSettings } from '@/components/PublicSettingsProvider';
import { toast } from '@/lib/toast';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

export default function CandidateRegistrationPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [completionMessage, setCompletionMessage] = useState('');
  const router = useRouter();
  const settings = usePublicSettings();
  const policy = settings?.registration;
  const registrationOpen = policy?.publicRegistration ?? true;
  const minimumPasswordLength = policy?.passwordMinLength ?? 12;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!registrationOpen) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/auth/candidate/register`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const body = await res.json().catch(() => null) as {
        error?: { message?: string };
        awaitingApproval?: boolean;
        requiresEmailVerification?: boolean;
        verificationEmailSent?: boolean;
      } | null;
      if (!res.ok) throw new Error(body?.error?.message ?? 'Registration failed.');

      if (body?.requiresEmailVerification) {
        toast.success(
          body.verificationEmailSent ? 'Check your inbox' : 'Account created',
          body.verificationEmailSent ? 'Use the verification link we sent to continue.' : 'Email delivery failed. You can request a new verification link.',
        );
        router.replace(`/career/verify-email?email=${encodeURIComponent(email)}`);
      } else if (body?.awaitingApproval) {
        setCompletionMessage('Your registration is complete and is waiting for administrator approval. You can sign in after the account is enabled.');
      } else {
        toast.success('Account created', 'Welcome to your career workspace.');
        router.replace('/career');
      }
    } catch (err) {
      toast.error('Registration failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/jobs" className="mb-6 inline-block text-sm font-semibold text-brand hover:underline">
          ← Browse jobs
        </Link>

        <h1 className="text-2xl font-bold text-ink">Create your career account</h1>
        <p className="mt-1.5 text-sm text-muted">Your profile and documents are private to your account.</p>

        {!registrationOpen ? (
          <div role="status" className="mt-6 rounded-xl border border-line bg-surface p-5 text-sm text-muted">
            Candidate registration is currently closed. Please check back later.
          </div>
        ) : completionMessage ? (
          <div role="status" className="mt-6 rounded-xl border border-line bg-surface p-5 text-sm text-muted">
            <p>{completionMessage}</p>
            <Link href="/career/login" className="mt-4 inline-block font-semibold text-brand hover:underline">Go to sign in</Link>
          </div>
        ) : (
          <>
            <div className="mt-6 space-y-3">
              <SocialLoginButton provider="google" />
              <SocialLoginButton provider="linkedin" />
              <SocialLoginButton provider="facebook" />
            </div>

            <div className="my-6 flex items-center gap-3">
              <hr className="flex-1 border-line" />
              <span className="text-xs text-muted">or register with email</span>
              <hr className="flex-1 border-line" />
            </div>

            {policy && (policy.emailVerificationRequired || policy.accountApprovalRequired) ? (
              <p className="mb-4 rounded-lg bg-surface px-4 py-3 text-sm text-muted">
                {policy.emailVerificationRequired ? 'You will need to verify your email address.' : ''}
                {policy.emailVerificationRequired && policy.accountApprovalRequired ? ' ' : ''}
                {policy.accountApprovalRequired ? 'Your account will be available after administrator approval.' : ''}
              </p>
            ) : null}

            <div className="rounded-2xl border border-line bg-bg p-6 shadow-sm">
              <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
                <FormField label="Full name" htmlFor="reg-name" required>
                  <Input id="reg-name" type="text" required autoComplete="name" value={name}
                    onChange={(e) => setName(e.target.value)} placeholder="Abebe Kebede" />
                </FormField>
                <FormField label="Email address" htmlFor="reg-email" required>
                  <Input id="reg-email" type="email" required autoComplete="email" value={email}
                    onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                </FormField>
                <FormField label="Password" htmlFor="reg-password" required hint={`At least ${minimumPasswordLength} characters`}>
                  <Input id="reg-password" type="password" required minLength={minimumPasswordLength}
                    autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••" />
                </FormField>
                <Button type="submit" loading={saving} size="lg" className="mt-2 w-full">
                  Create account
                </Button>
              </form>
            </div>
          </>
        )}

        <p className="mt-5 text-center text-sm text-muted">
          Already have an account?{' '}
          <Link href="/career/login" className="font-semibold text-brand hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
