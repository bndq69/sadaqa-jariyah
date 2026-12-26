import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Share2, HeartHandshake } from 'lucide-react';
import type { PublicMemorialData } from '../data/demoData';
import {
  formatGregorianArabic,
  formatHijriArabic,
  formatMonthYearArabic,
  getAnniversaryLabel,
} from '../shared/dates';
import {
  CLOSING_HADITH,
  CLOSING_HADITH_REF,
  getGenderCopy,
  OPENING_ISTIRJAA,
  OPENING_ISTIRJAA_REF,
  SURAH_FAJR_REF,
  SURAH_FAJR_VERSES,
} from '../shared/duas';
import { AudioButton } from './AudioButton';
import { DuaStepper } from './DuaStepper';
import { MemoryComposer } from './MemoryComposer';
import { GeometricEmblem, OrnamentDivider } from './Ornament';

interface MemorialViewProps {
  data: PublicMemorialData;
  onDuaTap: () => Promise<{ ok: true; total: number } | { ok: false; error: string }>;
  onSubmitMemory: (payload: { authorName: string; relationTag: string; body: string }) => Promise<{ ok: true } | { ok: false; error: string }>;
  isDemo?: boolean;
  compactPreview?: boolean;
}

export function MemorialView({
  data,
  onDuaTap,
  onSubmitMemory,
  isDemo = false,
  compactPreview = false,
}: MemorialViewProps) {
  const copy = getGenderCopy(data.gender);
  const anniversary = data.deathDate ? getAnniversaryLabel(data.deathDate, new Date(), data.gender) : '';
  const [duaTotal, setDuaTotal] = useState<number | null>(null);
  const [duaBusy, setDuaBusy] = useState(false);
  const [duaError, setDuaError] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  };

  const handleDua = async () => {
    if (duaBusy) return;
    setDuaBusy(true);
    setDuaError('');
    try {
      const res = await onDuaTap();
      if (res.ok) {
        setDuaTotal(res.total);
      } else {
        setDuaError(res.error);
      }
    } catch {
      setDuaError('تعذّر تسجيل الدعاء مؤقتاً — تقبّل الله منك.');
    } finally {
      setDuaBusy(false);
    }
  };

  const handleShare = async () => {
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    const text = `صدقة جارية — ${data.name}. ${copy.duaHeading}.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `صدقة جارية — ${data.name}`, text, url: cleanUrl });
        return;
      } catch {
        // User cancelled or share unsupported — fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(cleanUrl);
      showToast('تم نسخ رابط الصفحة للمشاركة.');
    } catch {
      showToast('تعذّر نسخ الرابط تلقائياً.');
    }
  };

  return (
    <div className={compactPreview ? 'bg-[var(--bg)]' : 'ambient-bg min-h-screen'}>
      <div className={`mx-auto max-w-[680px] px-4 ${compactPreview ? 'py-6' : 'pb-16 pt-10 sm:px-6 sm:pb-20 sm:pt-14'}`}>
        {/* Opening Arch Sanctuary Hero */}
        <header className="arch-hero px-4 pb-10 pt-12 text-center sm:px-10 sm:pb-12 sm:pt-16">
          <p className="font-serif-ar mx-auto mb-2 max-w-[34ch] text-[clamp(1.22rem,2.9vw,1.48rem)] leading-[2] text-[var(--gold)]">
            {OPENING_ISTIRJAA}
          </p>
          <p className="m-0 mb-4 text-sm text-[var(--ink-soft)]">{OPENING_ISTIRJAA_REF}</p>

          <AudioButton enabled={data.audioEnabled} />

          {/* Portrait or Dignified No-Photo Geometric Emblem */}
          <div className="relative mx-auto mb-6 grid h-[152px] w-[152px] place-items-center sm:h-[176px] sm:w-[176px]">
            <span className="pointer-events-none absolute -inset-[6px] rounded-full border border-[var(--border-arch)]" aria-hidden="true" />
            {data.photoUrl ? (
              <div className="portrait-vignette relative h-full w-full overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface)]">
                <img
                  src={data.photoUrl}
                  alt={data.name || 'صورة الفقيد'}
                  width={176}
                  height={176}
                  fetchPriority="high"
                  className={`block h-full w-full object-cover object-top ${
                    data.photoTone === 'mono' ? 'portrait-mono' : 'portrait-natural'
                  }`}
                />
              </div>
            ) : (
              <div className="grid h-full w-full place-items-center rounded-full border border-[var(--border-arch)] bg-[var(--surface)]">
                <GeometricEmblem size={68} />
              </div>
            )}
          </div>

          {anniversary && (
            <p className="mb-2 inline-block text-sm font-medium text-[var(--gold)]">{anniversary}</p>
          )}

          <h1 className="font-serif-ar m-0 mb-3 text-[clamp(1.85rem,5vw,2.55rem)] font-bold leading-[1.3] text-[var(--ink)]">
            {data.name || 'الاسم الكريم'}
          </h1>

          {data.title && (
            <p className="m-0 mb-3 text-base leading-relaxed text-[var(--ink-muted)]">{data.title}</p>
          )}

          <div className="mb-7 grid justify-items-center gap-2 text-sm text-[var(--ink-soft)]">
            {data.birthDate && (
              <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1">
                <span>{copy.bornLabel}:</span>
                <span className="tabular-nums">{formatGregorianArabic(data.birthDate)}</span>
                <span className="tabular-nums text-[var(--ink-muted)]">
                  {formatHijriArabic(data.birthDate, data.hijriOffset)}
                </span>
              </div>
            )}
            {data.deathDate && (
              <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1">
                <span>{copy.passedLabel}:</span>
                <span className="tabular-nums">{formatGregorianArabic(data.deathDate)}</span>
                <span className="tabular-nums text-[var(--ink-muted)]">
                  {formatHijriArabic(data.deathDate, data.hijriOffset)}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={duaBusy}
            onClick={handleDua}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] px-9 text-base font-bold text-[var(--gold-ink)] transition-opacity hover:opacity-90 active:scale-[0.99] disabled:opacity-70"
          >
            <HeartHandshake className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            <span>{duaTotal !== null ? 'تقبّل الله دعاءك' : copy.primaryCta}</span>
          </button>

          {/* Count is revealed ONLY after visitor taps */}
          {duaTotal !== null && (
            <p role="status" aria-live="polite" className="tabular-nums mx-auto mt-4 max-w-[42ch] text-sm leading-relaxed text-[var(--ok-ink)]">
              {copy.primaryConfirm(duaTotal)}
            </p>
          )}
          {duaError && (
            <p role="alert" className="mx-auto mt-4 max-w-[42ch] text-sm text-[var(--err-ink)]">
              {duaError}
            </p>
          )}
        </header>

        <OrnamentDivider />

        {/* Surah Al-Fajr (27–30) Serene Band */}
        <section aria-label="آيات من سورة الفجر" className="px-4 py-2 text-center">
          <p className="font-serif-ar mx-auto mb-2 max-w-[34ch] text-[clamp(1.22rem,2.9vw,1.48rem)] leading-[2] text-[var(--gold)]">
            {SURAH_FAJR_VERSES}
          </p>
          <p className="m-0 text-sm text-[var(--ink-soft)]">{SURAH_FAJR_REF}</p>
        </section>

        <OrnamentDivider />

        {/* Verified Duas Stepper */}
        <DuaStepper gender={data.gender} fullName={data.name} />

        <OrnamentDivider />

        {/* Memories & Prayers Wall */}
        <section aria-labelledby="memories-heading">
          <div className="mb-6 text-center">
            <h2 id="memories-heading" className="font-serif-ar m-0 mb-2 text-[clamp(1.5rem,3.6vw,1.875rem)] font-bold text-[var(--ink)]">
              مواقف وذكريات ودعوات
            </h2>
            <p className="m-0 text-sm text-[var(--ink-muted)] sm:text-base">
              {data.gender === 'female'
                ? 'كلمات أهل الخير ممن عرفوها، لتبقى ذكراها حيّةً في القلوب'
                : 'كلمات أهل الخير ممن عرفوه، لتبقى ذكراه حيّةً في القلوب'}
            </p>
          </div>

          {data.memories.length > 0 ? (
            <div className="mb-8 grid gap-4">
              {data.memories.map((m) => (
                <article
                  key={m.id}
                  className="rounded-xl border border-[var(--border)] border-s-2 border-s-[var(--border-arch)] bg-[var(--surface)] px-6 py-5"
                >
                  <p className="m-0 mb-4 whitespace-pre-line text-base leading-[1.9] text-[var(--ink)]">
                    {m.body}
                  </p>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-t border-white/5 pt-3 text-sm">
                    <div>
                      <span className="font-semibold text-[var(--ink)]">{m.authorName}</span>
                      {m.relationTag && (
                        <span className="ms-2 font-medium text-[var(--gold)]">· {m.relationTag}</span>
                      )}
                    </div>
                    <span className="tabular-nums text-[var(--ink-soft)]">
                      {formatMonthYearArabic(m.createdAt)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="mb-8 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-6 py-8 text-center">
              <p className="m-0 text-base text-[var(--ink-muted)]">{copy.emptyMemories}</p>
            </div>
          )}

          {!compactPreview && (
            <MemoryComposer gender={data.gender} onSubmitMemory={onSubmitMemory} isDemo={isDemo} />
          )}
        </section>

        <OrnamentDivider />

        {/* Closing Hadith & Quiet Share */}
        <footer className="pt-2 text-center">
          <p className="font-serif-ar mx-auto mb-2 max-w-[48ch] text-xl leading-[2] text-[var(--ink-muted)]">
            {CLOSING_HADITH}
          </p>
          <p className="m-0 mb-8 text-sm text-[var(--ink-soft)]">{CLOSING_HADITH_REF}</p>

          {!compactPreview && (
            <div className="mb-8 flex justify-center">
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--border-control)] bg-transparent px-6 text-sm font-medium text-[var(--ink-muted)] transition-colors hover:border-[var(--gold)] hover:text-[var(--ink)]"
              >
                <Share2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                <span>مشاركة الصفحة</span>
              </button>
            </div>
          )}

          {!compactPreview && (
            <p className="m-0 text-sm text-[var(--ink-soft)]">
              صُنعت عبر{' '}
              <Link to="/" className="text-[var(--ink-muted)] underline decoration-[var(--border-arch)] underline-offset-4 hover:text-[var(--gold)]">
                صدقة جارية
              </Link>
            </p>
          )}
        </footer>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit max-w-[calc(100vw-32px)] rounded-full border border-[var(--border-arch)] bg-[var(--surface-soft)] px-5 py-3 text-center text-sm text-[var(--ink)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
