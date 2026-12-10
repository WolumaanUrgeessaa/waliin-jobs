'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSun, faMoon, faLaptop } from '@fortawesome/free-solid-svg-icons';
import { useTheme, type Theme } from './ThemeProvider';

const OPTIONS: { value: Theme; icon: typeof faSun; label: string }[] = [
  { value: 'light',  icon: faSun,    label: 'Light mode'  },
  { value: 'dark',   icon: faMoon,   label: 'Dark mode'   },
  { value: 'system', icon: faLaptop, label: 'System theme' },
];

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  // Cycle: light → dark → system → light
  function cycle() {
    const idx = OPTIONS.findIndex((o) => o.value === theme);
    const next = OPTIONS[(idx + 1) % OPTIONS.length];
    setTheme(next.value);
  }

  const current = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2];

  return (
    <button
      type="button"
      onClick={cycle}
      aria-label={`Current theme: ${current.label}. Click to switch.`}
      title={current.label}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink ${className}`}
    >
      <FontAwesomeIcon icon={current.icon} className="h-4 w-4" />
    </button>
  );
}
