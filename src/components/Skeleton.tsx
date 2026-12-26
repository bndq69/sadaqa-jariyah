export function MemorialSkeleton() {
  return (
    <div className="mx-auto max-w-[680px] px-4 py-12 sm:px-6" aria-busy="true" aria-label="جارٍ تحميل الصفحة">
      <div className="arch-hero px-6 pb-10 pt-16 text-center">
        <div className="skeleton-shimmer mx-auto mb-6 h-7 w-64 max-w-full rounded-md" />
        <div className="skeleton-shimmer mx-auto mb-6 h-40 w-40 rounded-full" />
        <div className="skeleton-shimmer mx-auto mb-4 h-10 w-72 max-w-full rounded-md" />
        <div className="skeleton-shimmer mx-auto mb-6 h-5 w-48 rounded-md" />
        <div className="skeleton-shimmer mx-auto h-12 w-44 rounded-full" />
      </div>
      <div className="mt-10 grid gap-4">
        <div className="skeleton-shimmer h-32 rounded-2xl" />
        <div className="skeleton-shimmer h-28 rounded-xl" />
        <div className="skeleton-shimmer h-28 rounded-xl" />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6" aria-busy="true" aria-label="جارٍ تحميل اللوحة">
      <div className="skeleton-shimmer mb-6 h-10 w-56 rounded-md" />
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="skeleton-shimmer h-24 rounded-2xl" />
        <div className="skeleton-shimmer h-24 rounded-2xl" />
        <div className="skeleton-shimmer h-24 rounded-2xl" />
      </div>
      <div className="grid gap-4">
        <div className="skeleton-shimmer h-36 rounded-2xl" />
        <div className="skeleton-shimmer h-36 rounded-2xl" />
      </div>
    </div>
  );
}
