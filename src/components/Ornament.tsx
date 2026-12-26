export function OrnamentDivider() {
  return (
    <div
      className="my-10 flex items-center justify-center gap-4 text-[var(--gold)] opacity-75"
      aria-hidden="true"
    >
      <span className="h-px flex-1 bg-gradient-to-l from-[var(--border-arch)] to-transparent" />
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
        <rect x="6" y="6" width="12" height="12" />
        <rect x="6" y="6" width="12" height="12" transform="rotate(45 12 12)" />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-r from-[var(--border-arch)] to-transparent" />
    </div>
  );
}

export function GeometricEmblem({ size = 68 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      stroke="#D4B782"
      strokeWidth="1.2"
      aria-hidden="true"
    >
      <rect x="14" y="14" width="36" height="36" />
      <rect x="14" y="14" width="36" height="36" transform="rotate(45 32 32)" />
      <circle cx="32" cy="32" r="8" />
    </svg>
  );
}
