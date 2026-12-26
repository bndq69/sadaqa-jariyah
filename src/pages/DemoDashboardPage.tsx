import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Download, EyeOff, Trash2 } from 'lucide-react';
import { FICTIONAL_DEMO_MEMORIAL, FICTIONAL_DEMO_PENDING } from '../data/demoData';
import { buildKeepsakeHtml } from '../shared/keepsake';
import { formatMonthYearArabic } from '../shared/dates';
import { NotificationPanel } from '../components/NotificationPanel';

interface DemoMemoryItem {
  id: string;
  authorName: string;
  relationTag: string;
  body: string;
  status: 'pending' | 'approved' | 'hidden';
  createdAt: string;
}

export function DemoDashboardPage() {
  const [items, setItems] = useState<DemoMemoryItem[]>([
    ...FICTIONAL_DEMO_PENDING,
    ...FICTIONAL_DEMO_MEMORIAL.memories.map((m) => ({ ...m, status: 'approved' as const })),
  ]);
  const [msg, setMsg] = useState('');

  const updateItem = (id: string, next: 'approved' | 'hidden' | 'delete') => {
    if (next === 'delete') {
      setItems((prev) => prev.filter((i) => i.id !== id));
    } else {
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, status: next } : i)));
    }
    setMsg('تم التعديل في المعاينة المحلية فقط.');
  };

  const downloadDemoKeepsake = () => {
    const html = buildKeepsakeHtml({
      name: FICTIONAL_DEMO_MEMORIAL.name,
      title: FICTIONAL_DEMO_MEMORIAL.title,
      gender: FICTIONAL_DEMO_MEMORIAL.gender,
      birthDate: FICTIONAL_DEMO_MEMORIAL.birthDate,
      deathDate: FICTIONAL_DEMO_MEMORIAL.deathDate,
      hijriOffset: 0,
      photoTone: 'natural',
      photoDataUrl: null,
      duaTotal: 17,
      memories: items
        .filter((i) => i.status === 'approved')
        .map((i) => ({ authorName: i.authorName, relationTag: i.relationTag, body: i.body, createdAt: i.createdAt })),
      exportedAtIso: new Date().toISOString(),
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sadaqa-jariyah-demo-keepsake.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg('تم تحميل نسخة بدون إنترنت.');
  };

  return (
    <div className="ambient-bg min-h-screen">
      <div className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface-soft)]/95 px-4 py-2 text-center text-sm text-[var(--ink-muted)]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span>معاينة لوحة الأسرة — بيانات افتراضية مش بتتحفظ</span>
          <Link to="/demo" className="inline-flex min-h-[44px] items-center font-medium text-[var(--gold)] no-underline hover:underline">
            ارجع لصفحة المثال
          </Link>
        </div>
      </div>

      <main className="mx-auto grid max-w-4xl gap-8 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif-ar m-0 mb-1 text-3xl font-bold text-[var(--ink)]">لوحة الأسرة (معاينة)</h1>
            <p className="m-0 text-sm text-[var(--ink-muted)]">{FICTIONAL_DEMO_MEMORIAL.name}</p>
          </div>
          <span className="whitespace-nowrap rounded-full bg-[var(--ok-bg)] px-4 py-2 text-sm font-medium text-[var(--ok-ink)]">
            مفعّلة (مثال)
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <p className="m-0 text-sm text-[var(--ink-soft)]">الزيارات</p>
            <p className="tabular-nums m-0 mt-2 text-3xl font-bold text-[var(--ink)]">42</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <p className="m-0 text-sm text-[var(--ink-soft)]">الدعوات</p>
            <p className="tabular-nums m-0 mt-2 text-3xl font-bold text-[var(--gold)]">17</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <p className="m-0 text-sm text-[var(--ink-soft)]">بانتظار المراجعة</p>
            <p className="tabular-nums m-0 mt-2 text-3xl font-bold text-[var(--warn-ink)]">
              {items.filter((i) => i.status === 'pending').length}
            </p>
          </div>
        </div>

        {msg && (
          <p role="status" className="m-0 rounded-[10px] bg-[var(--ok-bg)] px-4 py-3 text-sm text-[var(--ok-ink)]">
            {msg}
          </p>
        )}

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="m-0 mb-4 text-lg font-bold text-[var(--ink)]">مراجعة المشاركات</h2>
          <div className="grid gap-4">
            {items.map((m) => (
              <article key={m.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm">
                    <strong className="text-[var(--ink)]">{m.authorName}</strong>
                    {m.relationTag && <span className="ms-2 text-[var(--gold)]">· {m.relationTag}</span>}
                  </div>
                  <span className="whitespace-nowrap rounded-full bg-[var(--surface-soft)] px-3 py-1 text-sm text-[var(--ink-muted)]">
                    {m.status === 'pending' ? 'معلّقة' : m.status === 'approved' ? 'معتمدة' : 'مخفية'}
                  </span>
                </div>
                <p className="m-0 mb-4 text-base text-[var(--ink)]">{m.body}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="tabular-nums text-sm text-[var(--ink-soft)]">{formatMonthYearArabic(m.createdAt)}</span>
                  <div className="flex flex-wrap gap-2">
                    {m.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => updateItem(m.id, 'approved')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--ok-ink)] px-4 text-sm text-[var(--ok-ink)]"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>اعتماد</span>
                      </button>
                    )}
                    {m.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => updateItem(m.id, 'hidden')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)]"
                      >
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                        <span>إخفاء</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => updateItem(m.id, 'delete')}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--err-ink)] px-4 text-sm text-[var(--err-ink)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <NotificationPanel
          scope="tenant"
          readOnlyDemo
          pushConfigured={false}
          notifications={[
            {
              id: 'n-demo-1',
              title: 'مشاركة جديدة بانتظار المراجعة',
              body: 'أرسل "سمير عبد العزيز" مشاركة في صفحة المعاينة.',
              is_read: 0,
              created_at: '2026-11-20T10:00:00Z',
            },
          ]}
          onMarkAllRead={async () => setMsg('تم تحديد التنبيهات كمقروءة في المعاينة.')}
        />

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="m-0 mb-2 text-lg font-bold text-[var(--ink)]">حفظ نسخة بدون إنترنت</h2>
          <p className="m-0 mb-4 text-sm text-[var(--ink-muted)]">
            احتفظ بنسخة كاملة من الصفحة على جهازك وتفتحها في أي وقت بدون إنترنت.
          </p>
          <button
            type="button"
            onClick={downloadDemoKeepsake}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] px-6 text-sm font-bold text-[var(--gold-ink)]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>تحميل نسخة بدون إنترنت</span>
          </button>
        </section>
      </main>
    </div>
  );
}
