export function ApplyButton({
  applyUrl,
  employerName,
}: {
  applyUrl: string | null;
  employerName: string | null;
}) {
  const safeUrl = (() => {
    if (!applyUrl) return null;
    try {
      const url = new URL(applyUrl);
      return url.protocol === 'http:' || url.protocol === 'https:' ? applyUrl : null;
    } catch {
      return null;
    }
  })();

  if (!safeUrl) {
    return (
      <p className="rounded-lg border border-dashed border-line bg-surface px-4 py-3 text-sm text-muted">
        No application link is available for this listing yet. Check the original source for
        updates.
      </p>
    );
  }

  const host = (() => {
    try {
      return new URL(safeUrl).hostname;
    } catch {
      return 'the original source';
    }
  })();

  return (
    <div className="space-y-2">
      <a
        href={safeUrl}
        target="_blank"
        rel="noopener noreferrer external"
        className="inline-flex items-center justify-center rounded-lg bg-accent px-6 py-3 text-sm font-semibold text-white hover:bg-accent-dark"
      >
        Apply on original site →
      </a>
      <p className="text-xs text-muted">
        You will leave Waliin Jobs and continue on {host}
        {employerName ? ` (${employerName})` : ''}. Applications are handled by the original
        publisher.
      </p>
    </div>
  );
}
