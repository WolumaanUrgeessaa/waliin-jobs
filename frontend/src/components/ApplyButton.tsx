import Link from 'next/link';

export function ApplyButton({
  jobId,
  applyUrl,
  applicationEmail,
  applicationMode,
  employerName,
}: {
  jobId: string;
  applyUrl: string | null;
  applicationEmail: string | null;
  applicationMode: 'DIRECT' | 'EXTERNAL' | 'BOTH';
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

  const host = (() => {
    try {
      return safeUrl ? new URL(safeUrl).hostname : applicationEmail ? 'the employer email destination' : 'the original source';
    } catch {
      return 'the original source';
    }
  })();

  return (
    <div className="space-y-3">
      {applicationMode === 'DIRECT' || applicationMode === 'BOTH' ? (
        <Link href={`/career/apply/${jobId}`} className="inline-flex items-center justify-center rounded-lg bg-accent px-6 py-3 text-sm font-semibold text-white hover:bg-accent-dark">
          Apply directly through Waliin Jobs
        </Link>
      ) : null}
      {applicationMode === 'EXTERNAL' || applicationMode === 'BOTH' ? (
        safeUrl ? (
          <div>
            <a href={safeUrl} target="_blank" rel="noopener noreferrer external" className="inline-flex items-center justify-center rounded-lg border border-accent px-6 py-3 text-sm font-semibold text-accent hover:bg-accent/10">
              Apply on employer website →
            </a>
            <p className="mt-2 text-xs text-muted">You will leave Waliin Jobs and continue on {host}{employerName ? ` (${employerName})` : ''}. Clicking the link does not mark an application as submitted.</p>
            <Link href={`/career/applications/record/${jobId}`} className="mt-2 inline-block text-xs font-semibold text-brand hover:underline">Record an external application after submitting it</Link>
          </div>
        ) : applicationEmail ? (
          <div>
            <a href={`mailto:${applicationEmail}`} className="inline-flex items-center justify-center rounded-lg border border-accent px-6 py-3 text-sm font-semibold text-accent hover:bg-accent/10">Apply via email</a>
            <p className="mt-2 text-xs text-muted">Use the employer email destination, then record the application in My Applications after submitting.</p>
            <Link href={`/career/applications/record/${jobId}`} className="mt-2 inline-block text-xs font-semibold text-brand hover:underline">Record an external application after submitting it</Link>
          </div>
        ) : null
      ) : null}
      {!safeUrl && !applicationEmail && applicationMode === 'EXTERNAL' ? <p className="rounded-lg border border-dashed border-line bg-surface px-4 py-3 text-sm text-muted">No verified application destination is available for this listing yet.</p> : null}
    </div>
  );
}
