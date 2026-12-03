'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminTopbar }  from '@/components/admin/AdminTopbar';
import { Spinner }      from '@/components/ui/Spinner';

interface MeUser {
  id:    string;
  email: string;
  name:  string | null;
  role:  'ADMIN' | 'EDITOR';
  photoUrl?: string | null;
}

function readCsrf(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|; )wj_csrf=([^;]*)/);
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [user,       setUser]       = useState<MeUser | null>(null);
  const [checked,    setChecked]    = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const router = useRouter();

  const loadUser = useCallback(() => {
    let cancelled = false;
    fetch(
      `${process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000'}/api/v1/admin/auth/me`,
      { credentials: 'include', cache: 'no-store' },
    )
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) { router.replace('/admin/login'); return; }
        const body = (await res.json()) as { user: MeUser };
        setUser(body.user);
        setChecked(true);
      })
      .catch(() => { if (!cancelled) router.replace('/admin/login'); });
    return () => { cancelled = true; };
  }, [router]);

  useEffect(() => {
    return loadUser();
  }, [loadUser]);

  async function logout() {
    await fetch(
      `${process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000'}/api/v1/admin/auth/logout`,
      { method: 'POST', credentials: 'include', headers: { 'x-csrf-token': readCsrf() } },
    );
    router.replace('/admin/login');
  }

  /* Allow the topbar profile modal to update the displayed name */
  function handleNameUpdated(name: string) {
    setUser((prev) => prev ? { ...prev, name } : prev);
  }

  /* Loading / auth-check */
  if (!checked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <Spinner size="lg" label="Checking session…" />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg text-ink">
      <AdminTopbar
        onMenuClick={() => setMobileOpen(true)}
        user={user}
        onLogout={() => void logout()}
        onNameUpdated={handleNameUpdated}
      />

      <div className="flex flex-1 overflow-hidden">
        <AdminSidebar
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
          user={user}
          onLogout={() => void logout()}
        />

        <main
          id="admin-main-content"
          className="flex-1 overflow-y-auto p-6 focus:outline-none"
          tabIndex={-1}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
