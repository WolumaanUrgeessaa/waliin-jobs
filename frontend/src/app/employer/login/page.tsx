'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { toast } from '@/lib/toast';
import { employerApi } from '@/lib/employerApi';

export default function EmployerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      await employerApi.post('/api/v1/employer/auth/login', { email, password });
      router.replace('/employer');
    } catch (error) {
      toast.error('Sign-in failed', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/jobs" className="mb-6 inline-block text-sm font-semibold text-brand hover:underline">
          ← Browse jobs
        </Link>
        <h1 className="text-2xl font-bold text-ink">Employer sign in</h1>
        <p className="mt-1.5 text-sm text-muted">Sign in to an employer workspace you were invited to join.</p>
        <div className="mt-6 rounded-2xl border border-line bg-bg p-6 shadow-sm">
          <form onSubmit={(event) => void submit(event)} className="space-y-4">
            <FormField label="Email address" htmlFor="employer-email" required>
              <Input id="employer-email" type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} />
            </FormField>
            <FormField label="Password" htmlFor="employer-password" required>
              <Input id="employer-password" type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </FormField>
            <Button type="submit" loading={loading} size="lg" className="w-full">Sign in</Button>
          </form>
        </div>
        <p className="mt-5 text-center text-sm text-muted">
          Have an invitation link?{' '}
          <Link href="/employer/accept-invitation" className="font-semibold text-brand hover:underline">Accept invitation</Link>
        </p>
      </div>
    </main>
  );
}
