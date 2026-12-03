'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUp } from '@fortawesome/free-solid-svg-icons';
import { useScrollProgress } from '@/hooks/useScrollProgress';

const SIZE     = 48;          // overall button diameter (px)
const STROKE   = 3;
const R        = (SIZE - STROKE * 2) / 2;
const CX       = SIZE / 2;
const CY       = SIZE / 2;
const CIRCUM   = 2 * Math.PI * R;

export function ScrollToTop() {
  const { scrolled, progress } = useScrollProgress();

  function scrollToTop() {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({ top: 0, behavior: prefersReduced ? 'instant' : 'smooth' });
  }

  if (!scrolled) return null;

  const dashOffset = CIRCUM * (1 - progress);

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Scroll to top"
      title="Scroll to top"
      className={[
        'fixed bottom-6 right-6 z-[200]',
        'flex h-12 w-12 items-center justify-center rounded-full',
        'bg-bg shadow-lg border border-line',
        'text-brand hover:text-brand-dark',
        'transition-all duration-300',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2',
      ].join(' ')}
    >
      {/* Circular progress ring */}
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        fill="none"
        aria-hidden="true"
        className="absolute inset-0"
        style={{ transform: 'rotate(-90deg)' }}
      >
        {/* Track */}
        <circle
          cx={CX} cy={CY} r={R}
          stroke="currentColor"
          strokeWidth={STROKE}
          strokeOpacity="0.12"
          className="text-brand"
        />
        {/* Progress */}
        <circle
          cx={CX} cy={CY} r={R}
          stroke="#0b4fc4"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUM}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.1s linear' }}
        />
      </svg>

      {/* Arrow icon — centred over the ring */}
      <FontAwesomeIcon icon={faArrowUp} className="relative z-10 h-4 w-4" />
    </button>
  );
}
