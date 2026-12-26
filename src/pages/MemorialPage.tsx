import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { PublicMemorialData } from '../data/demoData';
import { MemorialView } from '../components/MemorialView';
import { MemorialSkeleton } from '../components/Skeleton';
import { NotFoundPage } from './NotFoundPage';

export function MemorialPage() {
  const { slug = '' } = useParams();
  const [state, setState] = useState<'loading' | 'ready' | 'notfound' | 'error'>('loading');
  const [data, setData] = useState<PublicMemorialData | null>(null);

  const load = async () => {
    setState('loading');
    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}`);
      if (res.status === 404) {
        setState('notfound');
        return;
      }
      if (!res.ok) {
        setState('error');
        return;
      }
      const json = (await res.json()) as PublicMemorialData;
      setData(json);
      setState('ready');

      // Privacy-safe daily visit bump — ONLY after confirming an active page (200)
      const key = `sj_v_${slug}`;
      try {
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, '1');
          fetch(`/api/p/${encodeURIComponent(slug)}/visit`, { method: 'POST' }).catch(() => undefined);
        }
      } catch {
        // Ignore storage failures
      }
    } catch {
      setState('error');
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  if (state === 'loading') return <MemorialSkeleton />;
  if (state === 'notfound') return <NotFoundPage />;
  if (state === 'error' || !data) {
    return (
      <div className="ambient-bg flex min-h-screen items-center justify-center px-4">
        <div className="max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <h1 className="font-serif-ar m-0 mb-3 text-2xl font-bold text-[var(--ink)]">تعذّر تحميل الصفحة</h1>
          <p className="m-0 mb-6 text-base text-[var(--ink-muted)]">تحقق من اتصال الإنترنت وحاول مرة أخرى.</p>
          <button
            type="button"
            onClick={load}
            className="min-h-[44px] rounded-full border border-[var(--gold)] px-7 text-base font-semibold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--gold-ink)]"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  return (
    <MemorialView
      data={data}
      onDuaTap={async () => {
        const res = await fetch(`/api/p/${encodeURIComponent(slug)}/dua`, { method: 'POST' });
        const json = (await res.json()) as { ok?: boolean; total?: number; error?: string };
        if (!res.ok || typeof json.total !== 'number') {
          return { ok: false, error: json.error ?? 'تعذّر تسجيل الدعاء حالياً.' };
        }
        return { ok: true, total: json.total };
      }}
      onSubmitMemory={async (payload) => {
        const res = await fetch(`/api/p/${encodeURIComponent(slug)}/memories`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return { ok: false, error: json.error ?? 'تعذّر إرسال المشاركة حالياً.' };
        return { ok: true };
      }}
    />
  );
}
