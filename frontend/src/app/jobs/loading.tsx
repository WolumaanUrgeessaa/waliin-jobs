import { JobCardSkeleton } from '@/components/ui/Skeleton';

export default function JobsLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      {/* Title skeleton */}
      <div className="mb-6 space-y-2">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-line" />
        <div className="h-4 w-72 animate-pulse rounded bg-line" />
      </div>
      {/* Filter skeleton */}
      <div className="mb-8 h-28 animate-pulse rounded-xl bg-line" />
      {/* Card skeletons */}
      <div className="grid gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <JobCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
