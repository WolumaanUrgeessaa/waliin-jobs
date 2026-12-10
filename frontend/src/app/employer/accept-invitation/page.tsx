'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { employerApi } from '@/lib/employerApi';

interface InvitationPreview {
  email: string;
  role: 'OWNER' | 'RECRUITER';
  expiresAt: string;
  passwordMinLength: number;
  organization: { id: string; name: string };
}

export default function EmployerInvitationPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const fragment = window.location.hash.slice(1);
      const inviteToken = new URLSearchParams(fragment).get('token') ?? '';
      window.history.replaceState(null, '', window.location.pathname);
      if (!inviteToken) {
        setError('This invitation link is missing its token. Ask the administrator to issue a new link.');
        return;
      }
      setToken(inviteToken);
      void employerApi.post<{ data: InvitationPreview }>('/api/v1/employer/auth/invitations/preview', { token: inviteToken })
        .then((result) => { if (active) setPreview(result.data); })
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : 'This invitation is no longer available.');
        });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await employerApi.post('/api/v1/employer/auth/invitations/accept', {
        token,
        name: name.trim() || undefined,
        password,
      });
      router.replace('/employer');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to accept this invitation.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/jobs" className="mb-6 inline-block text-sm font-semibold text-brand hover:underline">← Browse jobs</Link>
        <h1 className="text-2xl font-bold text-ink">Join an employer workspace</h1>
        {preview ? (
          <>
            <p className="mt-2 text-sm text-muted">
              Invitation for <span className="font-semibold text-ink">{preview.email}</span> to join{' '}
              <span className="font-semibold text-ink">{preview.organization.name}</span> as {preview.role.toLowerCase()}.
            </p>
            <div className="mt-6 rounded-2xl border border-line bg-bg p-6 shadow-sm">
              <form onSubmit={(event) => void submit(event)} className="space-y-4">
                <FormField label="Your name" htmlFor="employer-name" hint="Leave blank if you already have an employer account">
                  <Input id="employer-name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
                </FormField>
                <FormField label={name.trim() ? 'Create a password' : 'Employer account password'} htmlFor="employer-new-password" hint={name.trim() ? `At least ${preview.passwordMinLength} characters` : 'Enter your existing employer password, or enter a name above to create an account'} required>
                  <Input id="employer-new-password" type="password" required autoComplete="new-password" minLength={name.trim() ? preview.passwordMinLength : undefined} value={password} onChange={(event) => setPassword(event.target.value)} />
                </FormField>
                {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
                <Button type="submit" size="lg" loading={loading} className="w-full">Accept invitation</Button>
              </form>
            </div>
          </>
        ) : (
          <p role={error ? 'alert' : 'status'} className={`mt-3 text-sm ${error ? 'text-danger' : 'text-muted'}`}>
            {error || 'Checking your invitation…'}
          </p>
        )}
        <p className="mt-5 text-center text-sm text-muted">
          Already have an employer account?{' '}
          <Link href="/employer/login" className="font-semibold text-brand hover:underline">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
