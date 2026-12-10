'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SocialLoginButton } from '@/components/ui/SocialLoginButton';
import { Button }    from '@/components/ui/Button';
import { Input }        from '@/components/ui/Input';
import { FormField }    from '@/components/ui/FormField';
import { toast }        from '@/lib/toast';
import { candidateApi } from '@/lib/candidateApi';

export default function CandidateLoginPage() {
  const [email,    setEmail]   = useState('');
  const [password, setPassword]= useState('');
  const [loading,  setLoading] = useState(false);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await candidateApi.post('/admin/auth/candidate/login', { email, password });
      router.replace('/career');
    } catch (err) {
      toast.error('Sign-in failed', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">

        {/* Back link */}
        <Link href="/jobs" className="mb-6 inline-block text-sm font-semibold text-brand hover:underline">
          ← Browse jobs
        </Link>

        <h1 className="text-2xl font-bold text-ink">Welcome back</h1>
        <p className="mt-1.5 text-sm text-muted">Sign in to your career workspace.</p>

        {/* Social login */}
        <div className="mt-6 space-y-3">
          <SocialLoginButton provider="google" />
          <SocialLoginButton provider="linkedin" />
          <SocialLoginButton provider="facebook" />
        </div>

        {/* Divider */}
        <div className="my-6 flex items-center gap-3">
          <hr className="flex-1 border-line" />
          <span className="text-xs text-muted">or sign in with email</span>
          <hr className="flex-1 border-line" />
        </div>

        {/* Email/password */}
        <div className="rounded-2xl border border-line bg-bg p-6 shadow-sm">
          <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
            <FormField label="Email address" htmlFor="login-email" required>
              <Input
                id="login-email"
                type="email"
                required
                autoComplete="username"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </FormField>

            <FormField label="Password" htmlFor="login-password" required>
              <Input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </FormField>

            <Button type="submit" loading={loading} size="lg" className="mt-2 w-full">
              Sign in
            </Button>
          </form>
        </div>

        <p className="mt-5 text-center text-sm text-muted">
          New here?{' '}
          <Link href="/career/register" className="font-semibold text-brand hover:underline">
            Create a candidate account
          </Link>
        </p>
      </div>
    </div>
  );
}
