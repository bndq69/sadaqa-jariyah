import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { GeometricEmblem } from './Ornament';

export function PlatformShell({
  children,
  maxWidthClass = 'max-w-6xl',
  showHeaderNav = true,
  showHeaderCta = true,
}: {
  children: ReactNode;
  maxWidthClass?: string;
  showHeaderNav?: boolean;
  showHeaderCta?: boolean;
}) {
  return (
    <div className="ambient-bg flex min-h-screen flex-col">
      <header className="relative z-10 border-b border-[var(--border)] bg-[var(--bg)]/80">
        <div className={`mx-auto flex ${maxWidthClass} items-center justify-between gap-4 px-4 py-4 sm:px-6`}>
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-3 text-[var(--ink)] no-underline hover:text-[var(--gold)]"
          >
            <GeometricEmblem size={28} />
            <span className="font-serif-ar text-xl font-bold">صدقة جارية</span>
          </Link>
          {showHeaderNav && (
            <nav aria-label="التنقل الرئيسي" className="flex items-center gap-2 sm:gap-4">
              <Link
                to="/demo"
                className="inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-medium text-[var(--ink-muted)] no-underline hover:text-[var(--ink)]"
              >
                مثال حي
              </Link>
              {showHeaderCta && (
                <Link
                  to="/studio"
                  className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--gold)] px-4 text-sm font-semibold text-[var(--gold)] no-underline transition-colors hover:bg-[var(--gold)] hover:text-[var(--gold-ink)] whitespace-nowrap"
                >
                  أنشئ صفحة
                </Link>
              )}
            </nav>
          )}
        </div>
      </header>

      <main className="relative z-10 flex-1">{children}</main>

      <footer className="relative z-10 border-t border-[var(--border)] py-8">
        <div className={`mx-auto flex ${maxWidthClass} flex-col items-center justify-between gap-4 px-4 text-center text-sm text-[var(--ink-soft)] sm:flex-row sm:px-6 sm:text-start`}>
          <p className="m-0 text-balance">
            صُمّم هذا الموقع صدقةً جارية من إسلام محمد — تقبّل الله من الجميع.
          </p>
          <div className="flex items-center gap-4">
            <Link to="/#info" className="inline-flex min-h-[44px] items-center text-[var(--ink-muted)] no-underline hover:text-[var(--gold)]">
              معلومات تهمّك
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
