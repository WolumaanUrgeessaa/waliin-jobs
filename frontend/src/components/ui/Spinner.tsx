/**
 * Three-segment rotating spinner using brand colours.
 *
 * Segments:
 *   #0b4fc4  — brand blue   (primary)
 *   #ff7a00  — accent orange (secondary)
 *   #10b981  — emerald green (complementary)
 *
 * Respects prefers-reduced-motion: falls back to an opacity pulse.
 */

type SpinnerSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<SpinnerSize, number> = {
  sm: 16,
  md: 24,
  lg: 40,
  xl: 64,
};

interface SpinnerProps {
  size?:      SpinnerSize;
  label?:     string;
  className?: string;
}

export function Spinner({
  size = 'md',
  label = 'Loading…',
  className = '',
}: SpinnerProps) {
  const dim    = SIZE_MAP[size];
  const r      = (dim - 4) / 2;          // radius (2px stroke-width each side)
  const cx     = dim / 2;
  const cy     = dim / 2;
  const circum = 2 * Math.PI * r;
  const dash   = circum * 0.28;           // ~28% of circumference per segment

  return (
    <span
      role="status"
      aria-label={label || undefined}
      aria-live="polite"
      className={`inline-flex items-center justify-center ${className}`}
    >
      {label ? <span className="sr-only">{label}</span> : null}

      {/* reduced-motion: simple pulsing circle */}
      <svg
        width={dim}
        height={dim}
        viewBox={`0 0 ${dim} ${dim}`}
        fill="none"
        aria-hidden="true"
        className="motion-safe:hidden motion-reduce:block animate-pulse"
      >
        <circle cx={cx} cy={cy} r={r} stroke="#0b4fc4" strokeWidth="3" strokeOpacity="0.4" />
      </svg>

      {/* normal: three-segment spin */}
      <svg
        width={dim}
        height={dim}
        viewBox={`0 0 ${dim} ${dim}`}
        fill="none"
        aria-hidden="true"
        className="motion-reduce:hidden"
      >
        {/* Track */}
        <circle
          cx={cx} cy={cy} r={r}
          stroke="currentColor"
          strokeWidth="3"
          strokeOpacity="0.08"
          className="text-ink"
        />

        {/* Segment 1 — brand blue */}
        <circle
          cx={cx} cy={cy} r={r}
          stroke="#0b4fc4"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circum - dash}`}
          strokeDashoffset={0}
        >
          <animateTransform
            attributeName="transform"
            type="rotate"
            from={`0 ${cx} ${cy}`}
            to={`360 ${cx} ${cy}`}
            dur="1.1s"
            repeatCount="indefinite"
          />
        </circle>

        {/* Segment 2 — accent orange, 120° offset */}
        <circle
          cx={cx} cy={cy} r={r}
          stroke="#ff7a00"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circum - dash}`}
          strokeDashoffset={-(circum / 3)}
        >
          <animateTransform
            attributeName="transform"
            type="rotate"
            from={`0 ${cx} ${cy}`}
            to={`360 ${cx} ${cy}`}
            dur="1.1s"
            repeatCount="indefinite"
          />
        </circle>

        {/* Segment 3 — emerald, 240° offset */}
        <circle
          cx={cx} cy={cy} r={r}
          stroke="#10b981"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circum - dash}`}
          strokeDashoffset={-(circum * 2) / 3}
        >
          <animateTransform
            attributeName="transform"
            type="rotate"
            from={`0 ${cx} ${cy}`}
            to={`360 ${cx} ${cy}`}
            dur="1.1s"
            repeatCount="indefinite"
          />
        </circle>
      </svg>
    </span>
  );
}
