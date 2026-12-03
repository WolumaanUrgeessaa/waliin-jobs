'use client';

import { useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Spinner } from '@/components/ui/Spinner';
import { toast } from '@/lib/toast';

/**
 * OAuth redirect landing page. The backend sets the session cookie during the
 * callback, then redirects here with a `status` query param. On success we go
 * straight to the career workspace; on error we show a toast and send the user
 * back to the login page.
 */
function OAuthCallbackHandler() {
  const router = useRouter();
  const params = useSearchParams();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const status = params.get('status');
    const code = params.get('code');
    const provider = params.get('provider');

    if (status === 'success') {
      router.replace('/career');
      return;
    }

    // Error cases
    const providerLabel =
      provider === 'google' ? 'Google' :
      provider === 'linkedin' ? 'LinkedIn' :
      provider === 'facebook' ? 'Facebook' :
      'Social';

    const messages: Record<string, string> = {
      oauth_not_configured: `${providerLabel} sign-in is not configured on this server. Please use email/password.`,
      oauth_state_invalid: 'Sign-in session expired. Please try again.',
      oauth_exchange_failed: 'Could not complete sign-in with the provider. Please try again.',
      oauth_profile_failed: 'Could not retrieve your profile information. Please try again.',
      oauth_email_conflict: 'This email is already used by an administrator account. Use a different email or sign in with your password.',
      oauth_account_disabled: 'Your account has been disabled. Please contact support.',
      registration_closed: 'New candidate registrations are currently closed. Existing accounts can still sign in.',
      oauth_email_unverified: 'This provider did not confirm your email address. Use a verified email account or register with email and password.',
      oauth_approval_pending: 'Your account was created and is waiting for administrator approval. You can sign in after it is approved.',
      oauth_error: `${providerLabel} sign-in failed. Please try again.`,
    };

    if (code === 'oauth_approval_pending') {
      toast.success('Account registration received', messages.oauth_approval_pending);
      router.replace('/career/login');
      return;
    }

    toast.error(
      messages[code ?? 'oauth_error'] ?? messages.oauth_error,
      code === 'oauth_approval_pending' || code === 'registration_closed'
        ? undefined
        : 'You can still sign in with your email and password.',
    );
    router.replace('/career/login');
  }, [params, router]);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4">
      <div className="text-center">
        <Spinner size="lg" label="Completing sign-in…" />
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4">
          <Spinner size="lg" label="Loading…" />
        </div>
      }
    >
      <OAuthCallbackHandler />
    </Suspense>
  );
}
