'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useScrolled } from '@/hooks/useScrolled';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

interface HeaderProps {
  platformName?: string;
}

const NAV_LINKS = [
  { href: '/jobs',            label: 'Browse Jobs'    },
  { href: '/categories',      label: 'Categories'     },
  { href: '/locations',       label: 'Locations'      },
  { href: '/candidates',      label: 'Talent'         },
  { href: '/career/register', label: 'Career profile' },
  { href: '/employer/login',  label: 'Post jobs'      },
  { href: '/impact',          label: 'Impact'         },
  { href: '/about',           label: 'About'          },
];

export function Header({ platformName = 'Waliin Jobs' }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const scrolled  = useScrolled(8);
  const pathname  = usePathname();

  function isActive(href: string) {
    if (href === '/jobs') return pathname === '/jobs' || pathname.startsWith('/jobs/');
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <header
      className={[
        'sticky top-0 z-[100] w-full',
        'bg-bg/80 backdrop-blur-md',
        'transition-shadow duration-200',
        scrolled ? 'border-b border-line shadow-sm' : 'border-b border-transparent',
      ].join(' ')}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
        {/* Logo */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2"
          onClick={() => setOpen(false)}
        >
          <Image
            src="/logo.png"
            alt={`${platformName} logo`}
            width={130}
            height={35}
            priority
          />
        </Link>

        {/* Right side: ThemeToggle + hamburger */}
        <div className="ml-auto flex items-center gap-1 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"
            aria-expanded={open}
            aria-controls="primary-nav"
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Navigation */}
        <nav
          id="primary-nav"
          className={[
            open ? 'flex' : 'hidden',
            'w-full flex-col gap-0.5',
            'md:ml-auto md:flex md:w-auto md:flex-row md:items-center md:gap-0.5',
          ].join(' ')}
          aria-label="Primary"
        >
          {NAV_LINKS.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={[
                  'rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-brand-light text-brand'
                    : 'text-muted hover:bg-surface hover:text-ink',
                ].join(' ')}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            );
          })}

          {/* Theme toggle visible on desktop alongside nav links */}
          <span className="hidden md:inline-flex">
            <ThemeToggle className="ml-2" />
          </span>
        </nav>
      </div>
    </header>
  );
}
