'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Briefcase, Globe, RefreshCw, Tag, BarChart3,
  MapPin, Send, Users, ClipboardList, ChevronLeft, ChevronRight, X, Mail, Settings, Crown, Building2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRightFromBracket } from '@fortawesome/free-solid-svg-icons';
import { useLocalStorage } from '@/hooks/useLocalStorage';

interface NavItem {
  href:  string;
  label: string;
  Icon:  LucideIcon;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/admin',                  label: 'Dashboard',     Icon: LayoutDashboard },
  { href: '/admin/jobs',             label: 'Jobs',          Icon: Briefcase       },
  { href: '/admin/applications',     label: 'Applications',  Icon: ClipboardList   },
  { href: '/admin/sources',          label: 'Sources',       Icon: Globe           },
  { href: '/admin/import-runs',      label: 'Import runs',   Icon: RefreshCw       },
  { href: '/admin/categories',       label: 'Categories',    Icon: Tag             },
  { href: '/admin/locations',        label: 'Locations',     Icon: MapPin          },
  { href: '/admin/telegram',         label: 'Telegram',      Icon: Send            },
  { href: '/admin/email-deliveries', label: 'Email failures',Icon: Mail,  adminOnly: true },
  { href: '/admin/premium',          label: 'Premium',       Icon: Crown, adminOnly: true },
  { href: '/admin/impact',           label: 'Impact',        Icon: BarChart3, adminOnly: true },
  { href: '/admin/employers',        label: 'Employers',     Icon: Building2, adminOnly: true },
  { href: '/admin/users',            label: 'Users',         Icon: Users, adminOnly: true },
  { href: '/admin/audit',            label: 'Audit log',     Icon: ClipboardList, adminOnly: true },
  { href: '/admin/settings',         label: 'Settings',      Icon: Settings       },
];

interface AdminSidebarProps {
  /** Mobile drawer: controlled open state */
  mobileOpen:    boolean;
  onMobileClose: () => void;
  user: { email: string; name: string | null; role: string } | null;
  onLogout: () => void;
}

export function AdminSidebar({
  mobileOpen,
  onMobileClose,
  user,
  onLogout,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useLocalStorage('wj-admin-sidebar', false);

  function isActive(href: string) {
    return href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);
  }

  return (
    <>
      {/* ── Mobile backdrop ──────────────────────────────────────────────── */}
      {mobileOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[190] bg-black/40 md:hidden"
          onClick={onMobileClose}
        />
      )}

      {/* ── Sidebar panel ────────────────────────────────────────────────── */}
      <aside
        className={[
          /* Base */
          'flex flex-col border-r border-line bg-bg',
          'transition-[width,transform] duration-200 ease-in-out',
          /* Desktop sizing */
          'hidden md:flex',
          collapsed ? 'md:w-14' : 'md:w-56',
          /* Mobile: absolute drawer */
          mobileOpen
            ? 'fixed inset-y-0 left-0 z-[200] flex w-64 md:relative md:z-auto'
            : 'md:relative',
        ].join(' ')}
        aria-label="Admin navigation"
      >
        {/* Mobile close button */}
        <div className="flex items-center justify-between border-b border-line px-3 py-3 md:hidden">
          <span className="text-sm font-semibold text-ink">Admin menu</span>
          <button
            type="button"
            onClick={onMobileClose}
            aria-label="Close menu"
            className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        {/* Collapse toggle — desktop only */}
        <div className="hidden items-center justify-end border-b border-line px-2 py-2 md:flex">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {/* Nav items */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-2" aria-label="Admin">
          <ul className="space-y-0.5">
            {NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'ADMIN').map(({ href, label, Icon }) => {
              const active = isActive(href);
              return (
                <li key={href}>
                  {/* Tooltip wrapper — only shown when collapsed on desktop */}
                  <div className="group relative">
                    <Link
                      href={href}
                      aria-current={active ? 'page' : undefined}
                      onClick={onMobileClose}
                      className={[
                        'flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors',
                        collapsed ? 'md:justify-center' : '',
                        active
                          ? 'bg-brand text-white'
                          : 'text-muted hover:bg-surface hover:text-ink',
                      ].join(' ')}
                    >
                      <Icon size={18} className="shrink-0" />
                      <span
                        className={[
                          'truncate transition-opacity duration-200',
                          collapsed ? 'md:hidden' : '',
                        ].join(' ')}
                      >
                        {label}
                      </span>
                    </Link>

                    {/* Tooltip — only visible when collapsed on md+ */}
                    {collapsed && (
                      <span
                        aria-hidden="true"
                        className={[
                          'pointer-events-none absolute left-full top-1/2 z-[300] ml-2 -translate-y-1/2',
                          'hidden md:group-hover:block',
                          'whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-xs text-bg shadow-md',
                        ].join(' ')}
                      >
                        {label}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* User identity + sign-out */}
        <div
          className={[
            'border-t border-line p-3',
            collapsed ? 'md:flex md:justify-center' : '',
          ].join(' ')}
        >
          {/* Show name + role only — no email */}
          {!collapsed && user && (
            <div className="mb-2">
              <p className="truncate text-xs font-semibold text-ink">
                {user.name ?? 'Administrator'}
              </p>
              <span className="mt-0.5 inline-block rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                {user.role}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            title="Sign out"
            className={[
              'flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-danger',
              'hover:bg-danger-light transition-colors w-full',
              collapsed ? 'md:justify-center' : '',
            ].join(' ')}
          >
            <FontAwesomeIcon icon={faArrowRightFromBracket} className="h-4 w-4 shrink-0" />
            <span className={collapsed ? 'md:hidden' : ''}>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
