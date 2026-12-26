import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FICTIONAL_DEMO_MEMORIAL } from '../data/demoData';
import { MemorialView } from '../components/MemorialView';

export function DemoPage() {
  const [demoDuaCount, setDemoDuaCount] = useState(17);
  const [audioEnabled, setAudioEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: { audioEnabled?: boolean } | null) => {
        if (active && cfg && typeof cfg.audioEnabled === 'boolean') {
          setAudioEnabled(cfg.audioEnabled);
        }
      })
      .catch(() => {
        // Keep audio hidden if config cannot be fetched
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      {/* Slim single demo banner — keeps the rest of the page 100% authentic */}
      <div
        role="region"
        aria-label="تنبيه نسخة المعاينة"
        className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface-soft)]/95 px-4 py-2 text-center text-sm text-[var(--ink-muted)]"
      >
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span>دي نسخة تجريبية بهوية افتراضية — مفيش أي حاجة بتتحفظ</span>
          <Link
            to="/demo/dashboard"
            className="inline-flex min-h-[44px] items-center font-medium text-[var(--gold)] no-underline hover:underline"
          >
            جرّب لوحة الأسرة
          </Link>
        </div>
      </div>

      <MemorialView
        data={{ ...FICTIONAL_DEMO_MEMORIAL, audioEnabled }}
        isDemo
        onDuaTap={async () => {
          const next = demoDuaCount + 1;
          setDemoDuaCount(next);
          return { ok: true, total: next };
        }}
        onSubmitMemory={async () => ({ ok: true })}
      />
    </>
  );
}
