'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faShieldHalved, faChartLine, faGears, faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import { Button }    from '@/components/ui/Button';
import { Input }     from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { toast }     from '@/lib/toast';

const FEATURES = [
  { icon: faChartLine,    text: 'Real-time job pipeline dashboard' },
  { icon: faGears,        text: 'Source and ingestion management'  },
  { icon: faShieldHalved, text: 'Content moderation and review'    },
  { icon: faCircleCheck,  text: 'Audit log and access control'     },
] as const;

export default function AdminLoginPage() {
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000'}/api/v1/admin/auth/login`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, password }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? 'Login failed');
      }
      router.replace('/admin');
    } catch (err) {
      toast.error('Sign-in failed', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen">

      {/* ── Left panel: brand / feature list ────────────────────────── */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-brand px-12 py-14">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <Image src="/icon.png" alt="Waliin Jobs" width={40} height={40} className="brightness-0 invert" />
          <div>
            <p className="text-xl font-bold text-white">Waliin Jobs</p>
            <p className="text-xs text-brand-light/80 tracking-wide uppercase">Administration</p>
          </div>
        </div>

        {/* Headline */}
        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-bold leading-snug text-white">
              Manage Ethiopia&rsquo;s <br />job discovery platform
            </h1>
            <p className="mt-3 text-base text-brand-light/80 leading-relaxed">
              Review listings, configure data sources, and keep the platform running cleanly for every job seeker.
            </p>
          </div>

          <ul className="space-y-3">
            {FEATURES.map(({ icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-brand-light/90">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <FontAwesomeIcon icon={icon} className="h-3.5 w-3.5 text-white" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        {/* Footer */}
        <p className="text-xs text-brand-light/50">
          © {new Date().getFullYear()} Waliin Jobs · All rights reserved
        </p>
      </div>

      {/* ── Right panel: sign-in form ────────────────────────────────── */}
      <div className="flex flex-1 flex-col items-center justify-center bg-surface px-6 py-12">
        {/* Mobile brand mark */}
        <div className="mb-8 flex items-center gap-3 lg:hidden">
          <Image src="/icon.png" alt="Waliin Jobs" width={36} height={36} />
          <div>
            <p className="font-bold text-ink">Waliin Jobs</p>
            <p className="text-xs text-muted">Administration</p>
          </div>
        </div>

        <div className="w-full max-w-sm">
          {/* Heading */}
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-ink">Welcome back</h2>
            <p className="mt-1.5 text-sm text-muted">
              Sign in with your administrator or editor account.
            </p>
          </div>

          {/* Form card */}
          <div className="rounded-2xl border border-line bg-bg p-8 shadow-sm">
            <form onSubmit={(e) => void onSubmit(e)} className="space-y-5" noValidate>
              <FormField label="Email address" htmlFor="email" required>
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="username"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11"
                />
              </FormField>

              <FormField label="Password" htmlFor="password" required>
                <Input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11"
                />
              </FormField>

              <Button
                type="submit"
                loading={loading}
                size="lg"
                className="mt-2 w-full"
              >
                Sign in to admin
              </Button>
            </form>
          </div>

          {/* Back link */}
          <p className="mt-6 text-center text-sm text-muted">
            <Link href="/" className="font-semibold text-brand hover:underline">
              ← Back to Waliin Jobs
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
