export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-8 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading">
      <div className="animate-pulse">
        <div className="h-9 w-2/3 max-w-sm rounded-lg bg-paper-2" />
        <div className="mt-3 h-4 w-1/2 max-w-md rounded bg-paper-2" />
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-24 rounded-2xl border border-line bg-card" />
          ))}
        </div>
        <div className="mt-7 space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-20 rounded-2xl border border-line bg-card" />
          ))}
        </div>
      </div>
      <span className="sr-only">Loading TradeSure…</span>
    </main>
  );
}
