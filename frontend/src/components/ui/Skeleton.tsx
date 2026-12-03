interface SkeletonProps {
  className?: string;
  rounded?:   'sm' | 'md' | 'lg' | 'full';
}

const RADIUS: Record<NonNullable<SkeletonProps['rounded']>, string> = {
  sm:   'rounded',
  md:   'rounded-md',
  lg:   'rounded-xl',
  full: 'rounded-full',
};

export function Skeleton({ className = '', rounded = 'md' }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-line dark:bg-line/60 ${RADIUS[rounded]} ${className}`}
    />
  );
}

/** Convenience: a full job-card-shaped skeleton */
export function JobCardSkeleton() {
  return (
    <div className="rounded-xl border border-line bg-bg p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Skeleton className="h-5 w-20" rounded="full" />
        <Skeleton className="h-5 w-16" rounded="full" />
        <Skeleton className="h-5 w-24" rounded="full" />
      </div>
      <div className="mt-3 flex gap-6">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-28" />
      </div>
    </div>
  );
}
