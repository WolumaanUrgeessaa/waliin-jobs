'use client';

/**
 * Renders the public Header, Footer, and ScrollToTop only on non-admin routes.
 * Admin pages render their own full-screen shell inside (panel)/layout.tsx.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Header } from './Header';
import { Footer } from './Footer';
import { ScrollToTop } from './ui/ScrollToTop';
import { usePublicSettings } from './PublicSettingsProvider';
import type { ReactNode } from 'react';

const BREADCRUMB_LABELS: Record<string, string> = {
  jobs: 'Jobs',
  categories: 'Categories',
  locations: 'Locations',
  career: 'Career',
  applications: 'Applications',
  notifications: 'Notifications',
  register: 'Register',
  login: 'Sign in',
  about: 'About',
  contact: 'Contact',
  privacy: 'Privacy',
  terms: 'Terms',
};

function breadcrumbLabel(segment: string): string {
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    // Keep the raw path segment if it contains invalid encoding.
  }
  return BREADCRUMB_LABELS[decoded.toLowerCase()]
    ?? decoded.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Breadcrumbs({ pathname }: { pathname: string }) {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="mx-auto w-full max-w-6xl px-4 pt-4">
      <ol className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <li><Link href="/" className="hover:text-brand">Home</Link></li>
        {segments.map((segment, index) => {
          const href = `/${segments.slice(0, index + 1).join('/')}`;
          const current = index === segments.length - 1;
          return (
            <li key={href} className="flex items-center gap-2">
              <span aria-hidden="true">/</span>
              {current
                ? <span aria-current="page" className="text-ink">{breadcrumbLabel(segment)}</span>
                : <Link href={href} className="hover:text-brand">{breadcrumbLabel(segment)}</Link>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PublicShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith('/admin');
  const settings = usePublicSettings();

  if (isAdmin) {
    // Admin pages manage their own layout entirely — just render children.
    return <>{children}</>;
  }

  const general = settings?.general;
  const system = settings?.system;
  const appearance = settings?.appearance;

  return (
    <>
      {system?.announcementVisible && system.platformAnnouncement.trim() ? (
        <div role="status" className="bg-brand px-4 py-2 text-center text-sm font-medium text-white">
          {system.platformAnnouncement}
        </div>
      ) : null}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <Header platformName={general?.platformName} />
      {appearance?.breadcrumbsVisible ? <Breadcrumbs pathname={pathname} /> : null}
      <main id="main-content" className="flex-1">
        {system?.maintenanceMode ? (
          <section className="mx-auto flex min-h-[55vh] max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
            <p className="text-sm font-semibold uppercase tracking-wide text-brand">Maintenance</p>
            <h1 className="mt-3 text-3xl font-bold text-ink">We’ll be back soon</h1>
            <p className="mt-4 max-w-xl text-muted">{system.maintenanceMessage}</p>
            {general?.supportEmail ? (
              <a className="mt-6 font-semibold text-brand hover:underline" href={`mailto:${general.supportEmail}`}>
                Contact support
              </a>
            ) : null}
          </section>
        ) : children}
      </main>
      <Footer general={general} />
      {appearance?.backToTopVisible !== false ? <ScrollToTop /> : null}
    </>
  );
}
