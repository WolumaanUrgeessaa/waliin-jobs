import Link from 'next/link';

function pageHref(baseQuery: URLSearchParams, page: number): string {
  const next = new URLSearchParams(baseQuery);
  if (page <= 1) {
    next.delete('page');
  } else {
    next.set('page', String(page));
  }
  const qs = next.toString();
  return qs ? `/jobs?${qs}` : '/jobs';
}

export function Pagination({
  page,
  totalPages,
  total,
  baseQuery,
}: {
  page: number;
  totalPages: number;
  total: number;
  baseQuery: URLSearchParams;
}) {
  if (total === 0) return null;

  const previous = page > 1 ? pageHref(baseQuery, page - 1) : null;
  const next = page < totalPages ? pageHref(baseQuery, page + 1) : null;

  return (
    <nav
      className="mt-6 flex flex-wrap items-center justify-between gap-3"
      aria-label="Pagination"
    >
      <p className="text-sm text-muted">
        Page {page} of {totalPages} · {total} result{total === 1 ? '' : 's'}
      </p>
      <div className="flex gap-2">
        {previous ? (
          <Link
            href={previous}
            rel="prev"
            className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:border-brand hover:text-brand"
          >
            ← Previous
          </Link>
        ) : (
          <span className="cursor-not-allowed rounded-lg border border-line px-4 py-2 text-sm text-muted/60">
            ← Previous
          </span>
        )}
        {next ? (
          <Link
            href={next}
            rel="next"
            className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:border-brand hover:text-brand"
          >
            Next →
          </Link>
        ) : (
          <span className="cursor-not-allowed rounded-lg border border-line px-4 py-2 text-sm text-muted/60">
            Next →
          </span>
        )}
      </div>
    </nav>
  );
}
