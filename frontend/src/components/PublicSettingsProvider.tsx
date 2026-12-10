'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { API_BASE_URL } from '@/lib/api';
import { useTheme, type Theme } from '@/components/ui/ThemeProvider';

export interface PublicRuntimeSettings {
  general: {
    platformName: string;
    siteDescription: string;
    supportEmail: string;
    supportPhone: string;
    websiteUrl: string;
    socialTwitter: string;
    socialFacebook: string;
    socialLinkedIn: string;
    defaultLanguage: string;
    timezone: string;
    currency: string;
  };
  appearance: {
    primaryColor: string;
    accentColor: string;
    defaultTheme: Theme;
    fontFamily: string;
    contentMaxWidth: number;
    borderRadius: number;
    animationsEnabled: boolean;
    backToTopVisible: boolean;
    breadcrumbsVisible: boolean;
  };
  system: {
    maintenanceMode: boolean;
    maintenanceMessage: string;
    platformAnnouncement: string;
    announcementVisible: boolean;
  };
  registration: {
    publicRegistration: boolean;
    emailVerificationRequired: boolean;
    accountApprovalRequired: boolean;
    passwordMinLength: number;
  };
}

const SettingsContext = createContext<PublicRuntimeSettings | null>(null);

function applySettings(settings: PublicRuntimeSettings): void {
  const root = document.documentElement;
  const { appearance, general } = settings;
  const colorPattern = /^#[0-9a-fA-F]{6}$/;
  if (colorPattern.test(appearance.primaryColor)) {
    root.style.setProperty('--color-brand', appearance.primaryColor);
  }
  if (colorPattern.test(appearance.accentColor)) {
    root.style.setProperty('--color-accent', appearance.accentColor);
  }

  const safeFontFamily = appearance.fontFamily
    .replace(/[^A-Za-z0-9 ,'"-]/g, '')
    .slice(0, 160);
  if (safeFontFamily) {
    for (const token of ['--font-sans', '--font-serif', '--font-display']) {
      root.style.setProperty(token, safeFontFamily);
    }
  }

  const maxWidth = Number.isFinite(appearance.contentMaxWidth)
    ? Math.min(1920, Math.max(640, appearance.contentMaxWidth))
    : 1152;
  root.style.setProperty('--container-6xl', `${maxWidth}px`);
  const radius = Number.isFinite(appearance.borderRadius)
    ? Math.min(32, Math.max(0, appearance.borderRadius))
    : 12;
  for (const token of ['--radius-md', '--radius-lg', '--radius-xl', '--radius-2xl']) {
    root.style.setProperty(token, `${radius}px`);
  }
  root.dataset.animationsEnabled = String(appearance.animationsEnabled);

  if (/^[a-zA-Z]{2,3}(?:-[a-zA-Z]{2,8})?$/.test(general.defaultLanguage)) {
    root.lang = general.defaultLanguage;
  }
  root.dataset.timezone = general.timezone;
  root.dataset.currency = general.currency;
}

export function PublicSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PublicRuntimeSettings | null>(null);
  const pathname = usePathname();
  const { setDefaultTheme } = useTheme();

  useEffect(() => {
    if (pathname.startsWith('/admin')) return;
    const controller = new AbortController();
    void fetch(`${API_BASE_URL}/api/v1/settings`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Public settings are unavailable');
        return response.json() as Promise<{ data?: PublicRuntimeSettings }>;
      })
      .then((payload) => {
        const next = payload.data;
        if (!next || !next.general || !next.appearance || !next.system || !next.registration) return;
        applySettings(next);
        setDefaultTheme(next.appearance.defaultTheme);
        setSettings(next);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        // Keep the existing site defaults if settings cannot be fetched.
      });
    return () => controller.abort();
  }, [pathname, setDefaultTheme]);

  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

export function usePublicSettings(): PublicRuntimeSettings | null {
  return useContext(SettingsContext);
}
