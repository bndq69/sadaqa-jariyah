import { Link } from 'react-router-dom';
import { PlatformShell } from '../components/Layout';
import { GeometricEmblem } from '../components/Ornament';

export function NotFoundPage() {
  return (
    <PlatformShell maxWidthClass="max-w-3xl">
      <div className="mx-auto max-w-lg px-4 py-20 text-center sm:px-6">
        <div className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-full border border-[var(--border-arch)] bg-[var(--surface)]">
          <GeometricEmblem size={40} />
        </div>
        <h1 className="font-serif-ar m-0 mb-4 text-3xl font-bold text-[var(--ink)]">الصفحة غير موجودة</h1>
        <p className="m-0 mb-8 text-base leading-relaxed text-[var(--ink-muted)]">
          يمكن الصفحة لسه ما اتفعّلتش، أو رابطها اتغيّر، أو الأسرة مسحتها.
        </p>
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[var(--gold)] px-7 text-base font-semibold text-[var(--gold)] no-underline hover:bg-[var(--gold)] hover:text-[var(--gold-ink)]"
        >
          العودة للرئيسية
        </Link>
      </div>
    </PlatformShell>
  );
}
