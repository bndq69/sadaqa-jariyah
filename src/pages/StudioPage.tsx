import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, Eye, Loader2, MessageCircle, Upload, X } from 'lucide-react';
import { PlatformShell } from '../components/Layout';
import { MemorialView } from '../components/MemorialView';
import { Modal } from '../components/Modal';
import { compressPortraitImage } from '../lib/imageCompress';
import { normalizeSlug, validateSlug } from '../shared/slug';
import type { Gender } from '../shared/dates';
import type { PhotoTone } from '../shared/validation';

const DRAFT_KEY = 'sj_studio_draft_v1';

interface StudioDraft {
  name: string;
  title: string;
  gender: Gender;
  birthDate: string;
  deathDate: string;
  slug: string;
  photoTone: PhotoTone;
}

const BLANK_DRAFT: StudioDraft = {
  name: '',
  title: '',
  gender: 'male',
  birthDate: '',
  deathDate: '',
  slug: '',
  photoTone: 'natural',
};

function loadDraft(): StudioDraft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return BLANK_DRAFT;
    const parsed = JSON.parse(raw) as Partial<StudioDraft>;
    return {
      name: String(parsed.name ?? ''),
      title: String(parsed.title ?? ''),
      gender: parsed.gender === 'female' ? 'female' : 'male',
      birthDate: String(parsed.birthDate ?? ''),
      deathDate: String(parsed.deathDate ?? ''),
      slug: String(parsed.slug ?? ''),
      photoTone: parsed.photoTone === 'mono' ? 'mono' : 'natural',
    };
  } catch {
    return BLANK_DRAFT;
  }
}

export function StudioPage() {
  const [draft, setDraft] = useState<StudioDraft>(() => loadDraft());
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [slugStatus, setSlugStatus] = useState<{ kind: 'idle' | 'checking' | 'ok' | 'err'; text: string }>({
    kind: 'idle',
    text: '',
  });
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<{
    slug: string;
    dashboardPath: string;
    whatsappUrl: string | null;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Ignore quota errors
    }
  }, [draft]);

  useEffect(() => {
    const clean = normalizeSlug(draft.slug);
    if (!clean) {
      setSlugStatus({ kind: 'idle', text: '' });
      return;
    }
    const localCheck = validateSlug(clean);
    if (!localCheck.ok) {
      setSlugStatus({ kind: 'err', text: localCheck.error });
      return;
    }
    setSlugStatus({ kind: 'checking', text: 'جارٍ فحص توفر الرابط...' });
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/slug-check?slug=${encodeURIComponent(clean)}`);
        const json = (await res.json()) as { available?: boolean; error?: string };
        if (json.available) {
          setSlugStatus({ kind: 'ok', text: `الرابط متاح: /${clean}` });
        } else {
          setSlugStatus({ kind: 'err', text: json.error ?? 'هذا الرابط غير متاح.' });
        }
      } catch {
        setSlugStatus({ kind: 'idle', text: '' });
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [draft.slug]);

  const handlePhotoChange = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    const res = await compressPortraitImage(file);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setPhotoDataUrl(res.dataUrl);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: normalizeSlug(draft.slug),
          name: draft.name,
          title: draft.title,
          gender: draft.gender,
          birthDate: draft.birthDate || null,
          deathDate: draft.deathDate,
          hijriOffset: 0,
          photoTone: draft.photoTone,
          photoDataUrl,
          password,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        slug?: string;
        dashboardPath?: string;
        whatsappUrl?: string | null;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.slug) {
        setErrorMsg(json.error ?? 'تعذّر إنشاء الصفحة — راجع البيانات وحاول مرة أخرى.');
        return;
      }
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // Ignore
      }
      setCreated({
        slug: json.slug,
        dashboardPath: json.dashboardPath ?? `/${json.slug}/dashboard`,
        whatsappUrl: json.whatsappUrl ?? null,
      });
    } catch {
      setErrorMsg('تعذّر الاتصال حالياً — تأكد من الإنترنت وحاول مرة تانية.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewData = {
    slug: normalizeSlug(draft.slug) || 'preview',
    name: draft.name,
    title: draft.title,
    gender: draft.gender,
    birthDate: draft.birthDate || null,
    deathDate: draft.deathDate,
    hijriOffset: 0,
    photoUrl: photoDataUrl,
    photoTone: draft.photoTone,
    audioEnabled: false,
    memories: [],
  };

  if (created) {
    return (
      <PlatformShell maxWidthClass="max-w-3xl" showHeaderCta={false}>
        <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
          <span className="mb-4 inline-block whitespace-nowrap rounded-full bg-[var(--warn-bg)] px-4 py-2 text-sm font-medium text-[var(--warn-ink)]">
            قيد التفعيل
          </span>
          <h1 className="font-serif-ar m-0 mb-4 text-3xl font-bold text-[var(--ink)]">
            وصلت الصفحة بنجاح
          </h1>
          <p className="m-0 mb-4 text-base leading-[1.85] text-[var(--ink-muted)]">
            حفاظاً على الصفحة ومنعاً للمحتوى المزعج، لسه مش ظاهرة لحد ما نفعّلها. ابعتلنا رسالة الواتساب الجاهزة، وتقدر تدخل لوحة الأسرة من دلوقتي.
          </p>
          <p className="m-0 mb-8 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--ink-muted)]">
            الرابط المحجوز:{' '}
            <code dir="ltr" className="text-[var(--ink)]">
              {`${window.location.origin}/${created.slug}`}
            </code>
          </p>

          <div className="grid justify-items-center gap-4">
            {created.whatsappUrl && (
              <a
                href={created.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] px-8 text-base font-bold text-[var(--gold-ink)] no-underline sm:w-auto"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
                <span>ابعتلنا على واتساب للتفعيل</span>
              </a>
            )}

            <Link
              to={created.dashboardPath}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[var(--border-control)] px-6 text-sm font-medium text-[var(--ink-muted)] no-underline hover:border-[var(--gold)] hover:text-[var(--ink)]"
            >
              الدخول إلى لوحة الأسرة
            </Link>
          </div>
        </div>
      </PlatformShell>
    );
  }

  return (
    <PlatformShell maxWidthClass="max-w-6xl" showHeaderCta={false}>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-8 max-w-2xl">
          <h1 className="font-serif-ar m-0 mb-2 text-[clamp(1.75rem,4vw,2.4rem)] font-bold text-[var(--ink)]">
            أنشئ صفحة صدقة جارية
          </h1>
          <p className="m-0 text-base text-[var(--ink-muted)]">
            اكتب البيانات المطلوبة، وبعد ما تخلّص راسلنا على واتساب وهنفعّلهالك.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Form Column */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="grid gap-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 lg:col-span-7 sm:p-8"
          >
            {/* Name */}
            <div className="grid gap-2">
              <label htmlFor="studio-name" className="text-sm font-medium text-[var(--ink-muted)]">
                اسم الفقيد أو الفقيدة *
              </label>
              <input
                id="studio-name"
                type="text"
                required
                maxLength={80}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="مثال: الحاج محمد علي"
                className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)] placeholder:text-[var(--ink-soft)]"
              />
            </div>

            {/* Gender */}
            <div className="grid gap-2">
              <span className="text-sm font-medium text-[var(--ink-muted)]">النوع *</span>
              <div className="grid grid-cols-2 gap-3" role="group" aria-label="اختر النوع">
                <button
                  type="button"
                  aria-pressed={draft.gender === 'male'}
                  onClick={() => setDraft({ ...draft, gender: 'male' })}
                  className={`min-h-[44px] rounded-full border text-sm font-medium ${
                    draft.gender === 'male'
                      ? 'border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--gold)]'
                      : 'border-[var(--border-control)] bg-[var(--bg)] text-[var(--ink-muted)]'
                  }`}
                >
                  ذكر
                </button>
                <button
                  type="button"
                  aria-pressed={draft.gender === 'female'}
                  onClick={() => setDraft({ ...draft, gender: 'female' })}
                  className={`min-h-[44px] rounded-full border text-sm font-medium ${
                    draft.gender === 'female'
                      ? 'border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--gold)]'
                      : 'border-[var(--border-control)] bg-[var(--bg)] text-[var(--ink-muted)]'
                  }`}
                >
                  أنثى
                </button>
              </div>
            </div>

            {/* Optional Title */}
            <div className="grid gap-2">
              <label htmlFor="studio-title" className="text-sm font-medium text-[var(--ink-muted)]">
                سطر تعريفي <span className="text-[var(--ink-soft)]">اختياري</span>
              </label>
              <input
                id="studio-title"
                type="text"
                maxLength={100}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="مثال: معلم أجيال · رحل تاركاً أثراً طيباً"
                className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)] placeholder:text-[var(--ink-soft)]"
              />
            </div>

            {/* Dates */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <label htmlFor="studio-birth" className="text-sm font-medium text-[var(--ink-muted)]">
                  تاريخ الميلاد <span className="text-[var(--ink-soft)]">اختياري</span>
                </label>
                <input
                  id="studio-birth"
                  type="date"
                  value={draft.birthDate}
                  onChange={(e) => setDraft({ ...draft, birthDate: e.target.value })}
                  className="tabular-nums min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
                />
              </div>
              <div className="grid gap-2">
                <label htmlFor="studio-death" className="text-sm font-medium text-[var(--ink-muted)]">
                  تاريخ الوفاة *
                </label>
                <input
                  id="studio-death"
                  type="date"
                  required
                  value={draft.deathDate}
                  onChange={(e) => setDraft({ ...draft, deathDate: e.target.value })}
                  className="tabular-nums min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
                />
              </div>
            </div>

            {/* Optional photo (flat divider instead of nested bordered card) */}
            <div className="grid gap-3 border-t border-[var(--border)] pt-5">
              <label htmlFor="studio-photo" className="text-sm font-medium text-[var(--ink-muted)]">
                صورة الفقيد <span className="text-[var(--ink-soft)]">اختياري — بدونها يظهر شعار هندسي</span>
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="studio-photo"
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[var(--border-control)] px-5 text-sm text-[var(--ink-muted)] hover:border-[var(--gold)] hover:text-[var(--ink)]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{photoDataUrl ? 'تغيير الصورة' : 'اختر صورة'}</span>
                </label>
                <input
                  id="studio-photo"
                  type="file"
                  accept="image/webp,image/jpeg,image/png"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.currentTarget.value = '';
                    handlePhotoChange(file);
                  }}
                />
                {photoDataUrl && (
                  <>
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, photoTone: draft.photoTone === 'mono' ? 'natural' : 'mono' })}
                      className="min-h-[44px] rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)] hover:border-[var(--gold)] hover:text-[var(--ink)]"
                    >
                      {draft.photoTone === 'mono' ? 'ألوان طبيعية' : 'أبيض وأسود'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl(null)}
                      aria-label="إزالة الصورة"
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[var(--err-ink)] px-4 text-sm text-[var(--err-ink)]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>إزالة</span>
                    </button>
                  </>
                )}
              </div>
              <p className="m-0 text-sm text-[var(--ink-soft)]">
                تُصغّر تلقائياً لتبقى الصفحة سريعة.
              </p>
            </div>

            {/* Slug */}
            <div className="grid gap-2 border-t border-[var(--border)] pt-5">
              <label htmlFor="studio-slug" className="text-sm font-medium text-[var(--ink-muted)]">
                الرابط المختصر *
              </label>
              <input
                id="studio-slug"
                type="text"
                dir="ltr"
                required
                maxLength={48}
                value={draft.slug}
                onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                placeholder="mohamed-ali"
                className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-start text-base text-[var(--ink)] placeholder:text-[var(--ink-soft)]"
              />
              <p className="m-0 text-sm text-[var(--ink-soft)]">أحرف إنجليزية وأرقام وشرطة فقط.</p>
              {slugStatus.kind !== 'idle' && (
                <p
                  role="status"
                  className={`m-0 flex items-center gap-2 text-sm ${
                    slugStatus.kind === 'ok'
                      ? 'text-[var(--ok-ink)]'
                      : slugStatus.kind === 'err'
                        ? 'text-[var(--err-ink)]'
                        : 'text-[var(--ink-soft)]'
                  }`}
                >
                  {slugStatus.kind === 'ok' && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  {slugStatus.kind === 'err' && <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  <span>{slugStatus.text}</span>
                </p>
              )}
            </div>

            {/* Owner dashboard password */}
            <div className="grid gap-2">
              <label htmlFor="studio-password" className="text-sm font-medium text-[var(--ink-muted)]">
                كلمة سر لوحة الأسرة *
              </label>
              <input
                id="studio-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6 أحرف على الأقل"
                className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)] placeholder:text-[var(--ink-soft)]"
              />
            </div>

            {errorMsg && (
              <div role="alert" className="flex items-start gap-2 rounded-[10px] bg-[var(--err-bg)] px-4 py-3 text-sm text-[var(--err-ink)]">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Single preview button on mobile only */}
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setMobilePreviewOpen(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--border-control)] px-5 text-sm font-medium text-[var(--ink-muted)] lg:hidden"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>معاينة الصفحة</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] px-8 text-base font-bold text-[var(--gold-ink)] disabled:opacity-70"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'جارٍ الحفظ...' : 'حفظ الصفحة وطلب التفعيل'}</span>
              </button>
            </div>
          </form>

          {/* PC Sticky Live Preview (clean bezel, zero fake 5G/battery chrome) */}
          <aside aria-label="معاينة حية للصفحة" className="hidden lg:sticky lg:top-6 lg:col-span-5 lg:block">
            <div className="overflow-hidden rounded-3xl border border-[var(--border-arch)] bg-[var(--bg)]">
              <div className="border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center text-sm text-[var(--ink-soft)]">
                معاينة الصفحة
              </div>
              <div className="max-h-[78vh] overflow-y-auto">
                <MemorialView
                  data={previewData}
                  compactPreview
                  onDuaTap={async () => ({ ok: true, total: 1 })}
                  onSubmitMemory={async () => ({ ok: true })}
                />
              </div>
            </div>
          </aside>
        </div>
      </div>

      <Modal open={mobilePreviewOpen} title="معاينة الصفحة" onClose={() => setMobilePreviewOpen(false)}>
        <div className="max-h-[70vh] overflow-y-auto rounded-xl border border-[var(--border)]">
          <MemorialView
            data={previewData}
            compactPreview
            onDuaTap={async () => ({ ok: true, total: 1 })}
            onSubmitMemory={async () => ({ ok: true })}
          />
        </div>
      </Modal>
    </PlatformShell>
  );
}
