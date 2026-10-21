export function SearchBar({
  action = '/jobs',
  initialQuery = '',
  autoFocus = false,
}: {
  action?: string;
  initialQuery?: string;
  autoFocus?: boolean;
}) {
  return (
    <form action={action} method="get" className="flex w-full flex-col gap-2 sm:flex-row">
      <label htmlFor="job-search" className="sr-only">
        Search jobs
      </label>
      <input
        id="job-search"
        type="search"
        name="q"
        defaultValue={initialQuery}
        autoFocus={autoFocus}
        placeholder="Search title, employer, keyword…"
        maxLength={200}
        className="w-full flex-1 rounded-lg border border-line bg-white px-4 py-3 text-sm text-ink shadow-sm placeholder:text-muted/70"
      />
      <button
        type="submit"
        className="rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-dark"
      >
        Search jobs
      </button>
    </form>
  );
}
