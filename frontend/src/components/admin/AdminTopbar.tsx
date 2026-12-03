'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRightFromBracket, faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { ThemeToggle }        from '@/components/ui/ThemeToggle';
import { Avatar }             from '@/components/ui/Avatar';
import { AdminProfileModal }  from './AdminProfileModal';

interface AdminTopbarProps {
  onMenuClick: () => void;
  user: { email: string; name: string | null; role: string; photoUrl?: string | null } | null;
  onLogout: () => void;
  onNameUpdated: (name: string) => void;
}

export function AdminTopbar({ onMenuClick, user, onLogout, onNameUpdated }: AdminTopbarProps) {
  const [dropdownOpen,  setDropdownOpen]  = useState(false);
  const [profileOpen,   setProfileOpen]   = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  /* Close dropdown on outside click */
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [dropdownOpen]);

  const handlePhotoUpdate = async () => {
    // Photo upload is handled inside AdminProfileModal when it's open.
    // The Avatar in the topbar acts only as a visual indicator.
  };

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-bg px-4">
        {/* Mobile hamburger */}
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open admin navigation"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink md:hidden"
        >
          <Menu size={20} />
        </button>

        {/* Brand */}
        <Link href="/admin" className="flex items-center gap-2">
          <Image src="/icon.png" alt="Waliin Jobs" width={28} height={28} />
          <span className="hidden text-sm font-semibold text-ink sm:block">
            Waliin Jobs <span className="text-muted">Admin</span>
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />

          {/* Profile avatar dropdown */}
          {user && (
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
                aria-label="Open profile menu"
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface transition-colors"
              >
                {/* Avatar */}
                <Avatar
                  src={user.photoUrl}
                  name={user.name}
                  email={user.email}
                  size="sm"
                  editable
                  onPhotoUpdate={handlePhotoUpdate}
                />
                <span className="hidden text-xs font-medium text-ink sm:block">
                  {user.name ?? user.email.split('@')[0]}
                </span>
                <FontAwesomeIcon
                  icon={faChevronDown}
                  className={`h-3 w-3 text-muted transition-transform duration-150 ${dropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {/* Dropdown menu */}
              {dropdownOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-[250] mt-1.5 w-52 rounded-xl border border-line bg-bg py-1 shadow-lg"
                >
                  {/* User info header */}
                  <div className="border-b border-line px-4 py-3">
                    <p className="truncate text-xs font-semibold text-ink">{user.name ?? '—'}</p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                    <span className="mt-1 inline-block rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                      {user.role}
                    </span>
                  </div>

                  {/* Edit profile */}
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => { setDropdownOpen(false); setProfileOpen(true); }}
                    className="flex w-full items-center gap-3 px-4 py-2 text-sm text-ink hover:bg-surface"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-surface">
                      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </span>
                    Edit profile
                  </button>

                  <hr className="my-1 border-line" />

                  {/* Logout */}
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => { setDropdownOpen(false); onLogout(); }}
                    className="flex w-full items-center gap-3 px-4 py-2 text-sm text-danger hover:bg-danger-light"
                  >
                    <FontAwesomeIcon icon={faArrowRightFromBracket} className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Profile modal */}
      {profileOpen && user && (
        <AdminProfileModal
          user={user}
          onClose={() => setProfileOpen(false)}
          onNameUpdated={(name) => { onNameUpdated(name); setProfileOpen(false); }}
        />
      )}
    </>
  );
}
