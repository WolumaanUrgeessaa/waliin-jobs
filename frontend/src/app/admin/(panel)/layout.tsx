'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

interface MeUser {
  id: string;
  email: string;
  name: string | null;
  role: 'ADMIN' | 'EDITOR';
}

const NAV_ITEMS = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/jobs', label: 'Jobs' },
  { href: '/admin/sources', label: 'Sources' },
  { href: '/admin/import-runs', label: 'Import runs' },
  { href: '/admin/categories', label: 'Categories' },
  { href: '/admin/locations', label: 'Locations' },
  { href: '/admin/telegram', label: 'Telegram' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/audit', label: 'Audit log' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MeUser | null>(null);
  const [checked, setChecked] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000'}/api/v1/admin/auth/me`, {
      credentials: 'include',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          router.replace('/admin/login');
          return;
        }
        const body = (await res.json()) as { user: MeUser };
        setUser(body.user);
        setChecked(true);
      })
      .catch(() => {
        if (!cancelled) router.replace('/admin/login');
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function logout() {
    await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000'}/api/v1/admin/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'x-csrf-token': readCsrf() },
    });
    router.replace('/admin/login');
  }

  if (!checked) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted">
        Checking session…
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8">
      <aside className="w-52 shrink-0">
        <nav aria-label="Admin" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block rounded-md px-3 py-2 text-sm font-medium ${
                  active ? 'bg-brand text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-6 border-t border-slate-200 pt-4">
          <p className="truncate text-xs text-muted">{user?.email}</p>
          <p className="text-xs font-semibold text-slate-600">{user?.role}</p>
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-2 text-sm font-semibold text-brand hover:underline"
          >
            Sign out
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function readCsrf(): string {
  const match = document.cookie.match(/(?:^|; )wj_csrf=([^;]*)/);
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}
