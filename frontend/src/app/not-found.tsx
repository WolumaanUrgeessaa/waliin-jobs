import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-20 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-brand">404</p>
      <h1 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">Page not found</h1>
      <p className="mt-3 text-sm text-muted">
        The page you are looking for does not exist or the listing is no longer active.
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          Go home
        </Link>
        <Link
          href="/jobs"
          className="rounded-lg border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-brand hover:text-brand"
        >
          Browse jobs
        </Link>
      </div>
    </div>
  );
}
