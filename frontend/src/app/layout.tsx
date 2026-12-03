import type { Metadata } from 'next';
import { Toaster } from 'sonner';
import './globals.css';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import { PublicShell }   from '@/components/PublicShell';
import { PublicSettingsProvider } from '@/components/PublicSettingsProvider';

/* ── Metadata ────────────────────────────────────────────────────────── */
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Waliin Jobs — Better Jobs, Brighter Futures',
    template: '%s | Waliin Jobs',
  },
  description:
    'Discover job opportunities across Ethiopia. Waliin Jobs aggregates permitted listings from multiple sources with clear attribution and links to apply on the original site.',
  openGraph: {
    siteName: 'Waliin Jobs',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1536, height: 1024 }],
  },
  twitter: {
    card: 'summary_large_image',
    images: ['/og-image.png'],
  },
};

/* ── Root layout ─────────────────────────────────────────────────────── */
export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`h-full antialiased`}
    >
      <head>
        {/*
         * Anti-flicker: synchronously applies `dark` class before React
         * hydration — prevents flash of wrong-theme content.
         */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('wj-theme');var dark=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme:dark)').matches);document.documentElement.classList.toggle('dark',dark);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col bg-bg text-ink">
        <ThemeProvider>
          <PublicSettingsProvider>
            <PublicShell>{children}</PublicShell>
          </PublicSettingsProvider>

          {/*
           * Single global Toaster — top-right for both public and admin.
           * Admin panel layout no longer adds its own Toaster.
           */}
          <Toaster
            position="top-right"
            richColors
            closeButton
            toastOptions={{ classNames: { toast: 'text-sm' } }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
