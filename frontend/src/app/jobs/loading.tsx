export default function JobsLoading() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-10" aria-busy="true">
      <div className="h-8 w-48 rounded bg-line" />
      <div className="mt-4 h-4 w-72 rounded bg-line" />
      <div className="mt-8 h-12 w-full rounded-lg bg-line" />
      <div className="mt-6 h-40 w-full rounded-xl bg-line" />
      <div className="mt-4 space-y-3">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-28 w-full rounded-xl bg-line" />
        ))}
      </div>
    </div>
  );
}
