'use client';

import { forwardRef, useState } from 'react';
import { Button, type ButtonProps } from './Button';
import { GoogleIcon, LinkedInIcon, FacebookIcon } from './SocialIcons';

type SocialProvider = 'google' | 'linkedin' | 'facebook';

interface SocialLoginButtonProps extends Omit<ButtonProps, 'variant' | 'size' | 'leftIcon' | 'children'> {
  provider: SocialProvider;
  label?: string;
}

const providerConfig: Record<SocialProvider, {
  icon: React.ComponentType<{ className?: string }>;
  colorClass: string;
  defaultLabel: string;
}> = {
  google: {
    icon: GoogleIcon,
    colorClass: 'border-line hover:border-red-300 hover:bg-red-50/30',
    defaultLabel: 'Google',
  },
  linkedin: {
    icon: LinkedInIcon,
    colorClass: 'border-line hover:border-blue-400 hover:bg-blue-50/30',
    defaultLabel: 'LinkedIn',
  },
  facebook: {
    icon: FacebookIcon,
    colorClass: 'border-line hover:border-blue-600 hover:bg-blue-50/30',
    defaultLabel: 'Facebook',
  },
};

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

export const SocialLoginButton = forwardRef<HTMLButtonElement, SocialLoginButtonProps>(
  function SocialLoginButton(
    { provider, label, disabled, onClick, className = '', ...props },
    ref,
  ) {
    const config = providerConfig[provider];
    const Icon = config.icon;
    const [redirecting, setRedirecting] = useState(false);

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      setRedirecting(true);
      // Full-page redirect to the backend OAuth initiation endpoint.
      // This must leave the Next.js SPA (backend sets the session cookie and
      // redirects the browser back), so we use location.assign rather than
      // the Next.js router. The URL is always absolute (API_BASE_URL).
      const oauthUrl = new URL(`/api/v1/auth/oauth/${provider}`, API_BASE_URL);
      window.location.assign(oauthUrl.href);
      if (onClick) onClick(e);
    };

    return (
      <Button
        ref={ref}
        type="button"
        variant="outline"
        size="md"
        disabled={disabled}
        loading={redirecting}
        onClick={handleClick}
        className={`w-full justify-center gap-3 ${config.colorClass} ${className}`}
        leftIcon={<Icon className="h-4 w-4" />}
        {...props}
      >
        {label ?? `Continue with ${config.defaultLabel}`}
      </Button>
    );
  },
);
