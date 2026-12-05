export function PortfolioSkeleton() {
  return (
    <div
      className="min-h-screen bg-[var(--bg)] text-[var(--text)]"
      aria-busy="true"
      aria-label="Loading portfolio"
    >
      <div className="border-b border-[var(--border)] bg-[var(--bg)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="skeleton-bar h-4 w-28" />
          <div className="hidden items-center gap-8 md:flex">
            <div className="skeleton-bar h-3 w-14" />
            <div className="skeleton-bar h-3 w-14" />
            <div className="skeleton-bar h-3 w-16" />
            <div className="skeleton-bar h-3 w-20" />
          </div>
          <div className="skeleton-bar h-9 w-28" />
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-6 py-20 lg:grid-cols-12 lg:py-28">
        <div className="space-y-6 lg:col-span-8">
          <div className="skeleton-bar h-3 w-44" />
          <div className="space-y-3">
            <div className="skeleton-bar h-16 w-full max-w-2xl" />
            <div className="skeleton-bar h-16 w-3/4 max-w-lg" />
          </div>
          <div className="skeleton-bar h-5 w-full max-w-md" />
          <div className="flex gap-4 pt-3">
            <div className="skeleton-bar h-11 w-36" />
            <div className="skeleton-bar h-11 w-32" />
          </div>
        </div>
        <div className="lg:col-span-4">
          <div className="skeleton-bar aspect-[4/5] w-full" />
        </div>
      </div>

      <div className="border-t border-[var(--border)] bg-[var(--surface)] py-20">
        <div className="mx-auto max-w-6xl space-y-6 px-6">
          <div className="skeleton-bar h-3 w-28" />
          <div className="skeleton-bar h-10 w-64" />
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <div className="skeleton-bar h-24 w-full" />
            <div className="skeleton-bar h-24 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
