import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  Loader2,
  LogOut,
  MessageCircle,
  RefreshCw,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DashboardSkeleton } from '../components/Skeleton';
import { Modal } from '../components/Modal';
import { NotificationPanel, type NotificationItem } from '../components/NotificationPanel';
import { compressPortraitImage } from '../lib/imageCompress';
import { formatMonthYearArabic, type Gender } from '../shared/dates';
import { buildKeepsakeHtml, type KeepsakeInput } from '../shared/keepsake';
import type { PhotoTone, TenantStatus } from '../shared/validation';

interface TenantProfile {
  slug: string;
  name: string;
  title: string;
  gender: Gender;
  birthDate: string | null;
  deathDate: string;
  hijriOffset: number;
  photoUrl: string | null;
  photoTone: PhotoTone;
  status: TenantStatus;
  duaTotal: number;
}

interface DashMemory {
  id: string;
  authorName: string;
  relationTag: string;
  body: string;
  status: 'pending' | 'approved' | 'hidden';
  createdAt: string;
}

interface DashboardPayload {
  tenant: TenantProfile;
  stats: { visits: number; duaTotal: number; pendingMemories: number };
  whatsappUrl: string | null;
  memories: DashMemory[];
  notifications: NotificationItem[];
  pushConfigured: boolean;
}

function StatusPill({ status }: { status: TenantStatus }) {
  if (status === 'active') {
    return (
      <span className="whitespace-nowrap rounded-full bg-[var(--ok-bg)] px-4 py-2 text-sm font-medium text-[var(--ok-ink)]">
        مفعّلة
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="whitespace-nowrap rounded-full bg-[var(--warn-bg)] px-4 py-2 text-sm font-medium text-[var(--warn-ink)]">
        قيد التفعيل
      </span>
    );
  }
  return (
    <span className="whitespace-nowrap rounded-full bg-[var(--err-bg)] px-4 py-2 text-sm font-medium text-[var(--err-ink)]">
      {status === 'suspended' ? 'موقوفة' : 'غير نشطة'}
    </span>
  );
}

export function DashboardPage() {
  const { slug = '' } = useParams();
  const [phase, setPhase] = useState<'loading' | 'login' | 'ready' | 'error'>('loading');
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    title: '',
    gender: 'male' as Gender,
    birthDate: '',
    deathDate: '',
    photoTone: 'natural' as PhotoTone,
  });
  const [newPhotoDataUrl, setNewPhotoDataUrl] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchMe = async () => {
    setPhase('loading');
    try {
      const res = await fetch(`/api/tenant/${encodeURIComponent(slug)}/me`);
      if (res.status === 401) {
        setPhase('login');
        return;
      }
      if (!res.ok) {
        setPhase('error');
        return;
      }
      const json = (await res.json()) as DashboardPayload;
      setData(json);
      setEditForm({
        name: json.tenant.name,
        title: json.tenant.title,
        gender: json.tenant.gender,
        birthDate: json.tenant.birthDate ?? '',
        deathDate: json.tenant.deathDate,
        photoTone: json.tenant.photoTone,
      });
      setNewPhotoDataUrl(null);
      setRemovePhoto(false);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  };

  useEffect(() => {
    fetchMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    try {
      const res = await fetch(`/api/tenant/${encodeURIComponent(slug)}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: loginPassword }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setLoginError(json.error ?? 'تعذّر تسجيل الدخول.');
        return;
      }
      setLoginPassword('');
      await fetchMe();
    } catch {
      setLoginError('تعذّر الاتصال حالياً.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch(`/api/tenant/${encodeURIComponent(slug)}/logout`, { method: 'POST' });
    setData(null);
    setPhase('login');
  };

  const moderate = async (id: string, action: 'approve' | 'hide' | 'delete') => {
    setNotice(null);
    const res = await fetch(`/api/tenant/${encodeURIComponent(slug)}/memories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (!res.ok) {
      setNotice({ kind: 'err', text: 'تعذّر تحديث حالة المشاركة.' });
      return;
    }
    setNotice({ kind: 'ok', text: action === 'delete' ? 'تم حذف المشاركة.' : 'تم تحديث حالة المشاركة.' });
    await fetchMe();
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/tenant/${encodeURIComponent(slug)}/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...editForm,
          birthDate: editForm.birthDate || null,
          photoDataUrl: newPhotoDataUrl ?? undefined,
          removePhoto,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setNotice({ kind: 'err', text: json.error ?? 'تعذّر حفظ التعديلات.' });
        return;
      }
      setNotice({ kind: 'ok', text: 'تم حفظ التعديلات بنجاح.' });
      await fetchMe();
    } catch {
      setNotice({ kind: 'err', text: 'تعذّر الاتصال حالياً.' });
    } finally {
      setSaving(false);
    }
  };

  const downloadOfflineCopy = async () => {
    setNotice(null);
    try {
      const res = await fetch(`/api/tenant/${encodeURIComponent(slug)}/export`);
      if (!res.ok) {
        setNotice({ kind: 'err', text: 'تعذّر تجهيز النسخة المحفوظة.' });
        return;
      }
      const payload = (await res.json()) as KeepsakeInput;
      const content = buildKeepsakeHtml({ ...payload, hijriOffset: 0 });
      const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sadaqa-jariyah-${slug}.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice({ kind: 'ok', text: 'تم تحميل نسخة بدون إنترنت.' });
    } catch {
      setNotice({ kind: 'err', text: 'تعذّر تحميل النسخة حالياً.' });
    }
  };

  const publicPageUrl = data ? `${window.location.origin}/${data.tenant.slug}` : '';

  const copyPageLink = async () => {
    if (!publicPageUrl) return;
    setNotice(null);
    try {
      await navigator.clipboard.writeText(publicPageUrl);
      setCopiedLink(true);
      setNotice({ kind: 'ok', text: 'تم نسخ رابط الصفحة للمشاركة.' });
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setNotice({ kind: 'err', text: 'تعذّر نسخ الرابط تلقائياً — انسخه من المربع أعلاه.' });
    }
  };

  const sharePageLink = async () => {
    if (!publicPageUrl || !data) return;
    const shareTitle = `صدقة جارية — ${data.tenant.name}`;
    const shareText = `${shareTitle}. لا ${data.tenant.gender === 'female' ? 'تنسَها' : 'تنسَه'} من صالح دعائك.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: publicPageUrl });
        return;
      } catch {
        // User cancelled or share unsupported — fallback to clipboard
      }
    }
    await copyPageLink();
  };

  const confirmDelete = async () => {
    setDeleting(true);
    const res = await fetch(`/api/tenant/${encodeURIComponent(slug)}`, { method: 'DELETE' });
    setDeleting(false);
    if (!res.ok) {
      setNotice({ kind: 'err', text: 'تعذّر حذف الصفحة حالياً.' });
      setDeleteModalOpen(false);
      return;
    }
    window.location.href = '/';
  };

  if (phase === 'loading') return <DashboardSkeleton />;

  if (phase === 'login') {
    return (
      <div className="ambient-bg flex min-h-screen items-center justify-center px-4 py-12">
        <form
          onSubmit={handleLogin}
          className="grid w-full max-w-md gap-5 rounded-2xl border border-[var(--border-arch)] bg-[var(--surface)] p-8"
        >
          <div className="text-center">
            <h1 className="font-serif-ar m-0 mb-2 text-2xl font-bold text-[var(--ink)]">لوحة الأسرة</h1>
            <p className="m-0 text-sm text-[var(--ink-muted)]">أدخل كلمة سر الصفحة لإدارة المشاركات والتعديلات.</p>
          </div>

          <div className="grid gap-2">
            <label htmlFor="tenant-login-pw" className="text-sm font-medium text-[var(--ink-muted)]">
              كلمة السر
            </label>
            <input
              id="tenant-login-pw"
              type="password"
              required
              autoComplete="current-password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
            />
          </div>

          {loginError && (
            <div role="alert" className="flex items-start gap-2 rounded-[10px] bg-[var(--err-bg)] px-4 py-3 text-sm text-[var(--err-ink)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{loginError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loginBusy}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] text-base font-bold text-[var(--gold-ink)]"
          >
            {loginBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>دخول</span>
          </button>

          <Link to="/" className="text-center text-sm text-[var(--ink-soft)] no-underline hover:text-[var(--gold)]">
            العودة للرئيسية
          </Link>
        </form>
      </div>
    );
  }

  if (phase === 'error' || !data) {
    return (
      <div className="ambient-bg flex min-h-screen items-center justify-center px-4">
        <div className="max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <h1 className="font-serif-ar m-0 mb-3 text-2xl font-bold text-[var(--ink)]">تعذّر تحميل اللوحة</h1>
          <button
            type="button"
            onClick={fetchMe}
            className="min-h-[44px] rounded-full border border-[var(--gold)] px-6 text-sm font-semibold text-[var(--gold)]"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ambient-bg min-h-screen">
      <main className="mx-auto grid max-w-4xl gap-8 px-4 py-10 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-6">
          <div>
            <h1 className="font-serif-ar m-0 mb-1 text-3xl font-bold text-[var(--ink)]">لوحة الأسرة</h1>
            <p className="m-0 text-sm text-[var(--ink-muted)]">{data.tenant.name}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <StatusPill status={data.tenant.status} />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)] hover:border-[var(--gold)] hover:text-[var(--ink)]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>خروج</span>
            </button>
          </div>
        </header>

        {data.tenant.status === 'active' && (
          <section
            aria-label="رابط الصفحة للمشاركة"
            className="grid gap-4 rounded-2xl border border-[var(--border-arch)] bg-[var(--surface)] p-6"
          >
            <div>
              <h2 className="m-0 mb-1 text-lg font-bold text-[var(--ink)]">رابط الصفحة للمشاركة</h2>
              <p className="m-0 text-sm text-[var(--ink-muted)]">
                الصفحة مفعّلة وجاهزة — افتحها أو انسخ الرابط وابعته للعائلة والأحباب.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={publicPageUrl}
                aria-label="رابط الصفحة"
                onFocus={(e) => e.currentTarget.select()}
                className="min-h-[44px] w-full flex-1 rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-start text-sm text-[var(--ink)]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/${data.tenant.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] px-5 text-sm font-bold text-[var(--gold-ink)] no-underline hover:opacity-90"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>فتح الصفحة</span>
                </a>
                <button
                  type="button"
                  onClick={copyPageLink}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--border-control)] bg-transparent px-4 text-sm font-medium text-[var(--ink)] hover:border-[var(--gold)] hover:text-[var(--gold)]"
                >
                  {copiedLink ? <Check className="h-4 w-4 text-[var(--ok-ink)]" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  <span>{copiedLink ? 'تم النسخ' : 'نسخ الرابط'}</span>
                </button>
                <button
                  type="button"
                  onClick={sharePageLink}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--border-control)] bg-transparent px-4 text-sm font-medium text-[var(--ink-muted)] hover:border-[var(--gold)] hover:text-[var(--ink)]"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  <span>مشاركة</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {data.tenant.status === 'pending' && (
          <div className="grid gap-4 rounded-2xl border border-[var(--border-arch)] bg-[var(--warn-bg)] px-6 py-5 text-[var(--warn-ink)]">
            <div className="grid gap-2">
              <p className="m-0 text-sm leading-relaxed">
                الصفحة لسه قيد التفعيل ومش هتظهر للزوار غير بعد ما نفعّلها. تقدر تعدّل بياناتها من دلوقتي.
              </p>
              <p className="m-0 text-sm">
                الرابط المحجوز:{' '}
                <code dir="ltr" className="inline-block rounded bg-[var(--bg)]/50 px-2 py-0.5 text-sm">
                  {publicPageUrl}
                </code>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {data.whatsappUrl && (
                <a
                  href={data.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--warn-ink)] px-5 text-sm font-semibold text-[var(--warn-ink)] no-underline"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>ابعتلنا على واتساب للتفعيل</span>
                </a>
              )}
              <button
                type="button"
                onClick={fetchMe}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--warn-ink)]/60 bg-transparent px-5 text-sm font-medium text-[var(--warn-ink)]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>تحديث الحالة</span>
              </button>
            </div>
          </div>
        )}

        {notice && (
          <div
            role={notice.kind === 'err' ? 'alert' : 'status'}
            className={`flex items-start gap-2 rounded-[10px] px-4 py-3 text-sm ${
              notice.kind === 'err'
                ? 'bg-[var(--err-bg)] text-[var(--err-ink)]'
                : 'bg-[var(--ok-bg)] text-[var(--ok-ink)]'
            }`}
          >
            {notice.kind === 'err' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Calm KPIs (zero painful relative visitor timestamps) */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="إحصاءات الصفحة">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <p className="m-0 text-sm text-[var(--ink-soft)]">الزيارات</p>
            <p className="tabular-nums m-0 mt-2 text-3xl font-bold text-[var(--ink)]">{data.stats.visits}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <p className="m-0 text-sm text-[var(--ink-soft)]">الدعوات</p>
            <p className="tabular-nums m-0 mt-2 text-3xl font-bold text-[var(--gold)]">{data.stats.duaTotal}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <p className="m-0 text-sm text-[var(--ink-soft)]">بانتظار المراجعة</p>
            <p className="tabular-nums m-0 mt-2 text-3xl font-bold text-[var(--warn-ink)]">
              {data.stats.pendingMemories}
            </p>
          </div>
        </section>

        {/* Moderation Queue */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="m-0 mb-4 text-lg font-bold text-[var(--ink)]">مراجعة المشاركات</h2>
          {data.memories.length === 0 ? (
            <p className="m-0 py-6 text-center text-sm text-[var(--ink-soft)]">
              لا توجد مشاركات بانتظار المراجعة أو معتمدة حالياً.
            </p>
          ) : (
            <div className="grid gap-4">
              {data.memories.map((m) => (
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
                  <p className="m-0 mb-4 whitespace-pre-line text-base text-[var(--ink)]">{m.body}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="tabular-nums text-sm text-[var(--ink-soft)]">
                      {formatMonthYearArabic(m.createdAt)}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {m.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => moderate(m.id, 'approve')}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--ok-ink)] px-4 text-sm text-[var(--ok-ink)]"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>اعتماد</span>
                        </button>
                      )}
                      {m.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => moderate(m.id, 'hide')}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)]"
                        >
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                          <span>إخفاء</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => moderate(m.id, 'delete')}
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
          )}
        </section>

        {/* Notifications */}
        <NotificationPanel
          scope="tenant"
          notifications={data.notifications}
          pushConfigured={data.pushConfigured}
          onMarkAllRead={async () => {
            await fetch(`/api/tenant/${encodeURIComponent(slug)}/notifications/read-all`, { method: 'POST' });
            await fetchMe();
          }}
        />

        {/* Edit Details */}
        <form onSubmit={saveProfile} className="grid gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="m-0 text-lg font-bold text-[var(--ink)]">تعديل بيانات الصفحة والصورة</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <label htmlFor="edit-name" className="text-sm font-medium text-[var(--ink-muted)]">الاسم</label>
              <input
                id="edit-name"
                type="text"
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="min-h-[44px] rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="edit-title" className="text-sm font-medium text-[var(--ink-muted)]">السطر التعريفي</label>
              <input
                id="edit-title"
                type="text"
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                className="min-h-[44px] rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="grid gap-2">
              <label htmlFor="edit-gender" className="text-sm font-medium text-[var(--ink-muted)]">النوع</label>
              <select
                id="edit-gender"
                value={editForm.gender}
                onChange={(e) => setEditForm({ ...editForm, gender: e.target.value === 'female' ? 'female' : 'male' })}
                className="min-h-[44px] rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
              >
                <option value="male">ذكر</option>
                <option value="female">أنثى</option>
              </select>
            </div>
            <div className="grid gap-2">
              <label htmlFor="edit-birth" className="text-sm font-medium text-[var(--ink-muted)]">الميلاد</label>
              <input
                id="edit-birth"
                type="date"
                value={editForm.birthDate}
                onChange={(e) => setEditForm({ ...editForm, birthDate: e.target.value })}
                className="tabular-nums min-h-[44px] rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="edit-death" className="text-sm font-medium text-[var(--ink-muted)]">الوفاة</label>
              <input
                id="edit-death"
                type="date"
                required
                value={editForm.deathDate}
                onChange={(e) => setEditForm({ ...editForm, deathDate: e.target.value })}
                className="tabular-nums min-h-[44px] rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
              />
            </div>
          </div>

          <div className="grid max-w-xs gap-2">
            <label htmlFor="edit-tone" className="text-sm font-medium text-[var(--ink-muted)]">لون الصورة</label>
            <select
              id="edit-tone"
              value={editForm.photoTone}
              onChange={(e) => setEditForm({ ...editForm, photoTone: e.target.value === 'mono' ? 'mono' : 'natural' })}
              className="min-h-[44px] rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
            >
              <option value="natural">ألوان طبيعية</option>
              <option value="mono">أبيض وأسود</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="edit-photo"
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[var(--border-control)] px-5 text-sm text-[var(--ink-muted)] hover:border-[var(--gold)] hover:text-[var(--ink)]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>رفع صورة جديدة</span>
            </label>
            <input
              id="edit-photo"
              type="file"
              accept="image/webp,image/jpeg,image/png"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.currentTarget.value = '';
                if (!file) return;
                const res = await compressPortraitImage(file);
                if (!res.ok) {
                  setNotice({ kind: 'err', text: res.error });
                  return;
                }
                setNewPhotoDataUrl(res.dataUrl);
                setRemovePhoto(false);
                setNotice({ kind: 'ok', text: 'تم تجهيز الصورة — اضغط حفظ التعديلات لاعتمادها.' });
              }}
            />
            {(data.tenant.photoUrl || newPhotoDataUrl) && !removePhoto && (
              <button
                type="button"
                onClick={() => {
                  setNewPhotoDataUrl(null);
                  setRemovePhoto(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[var(--err-ink)] px-4 text-sm text-[var(--err-ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>إزالة الصورة</span>
              </button>
            )}
          </div>

          <div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] px-7 text-sm font-bold text-[var(--gold-ink)] disabled:opacity-70"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>حفظ التعديلات</span>
            </button>
          </div>
        </form>

        {/* Exit Door: Single Offline Keepsake Copy */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="m-0 mb-2 text-lg font-bold text-[var(--ink)]">حفظ نسخة بدون إنترنت</h2>
          <p className="m-0 mb-4 text-sm text-[var(--ink-muted)]">
            احتفظ بنسخة كاملة من الصفحة على جهازك وتفتحها في أي وقت بدون إنترنت.
          </p>
          <button
            type="button"
            onClick={downloadOfflineCopy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] px-6 text-sm font-bold text-[var(--gold-ink)]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>تحميل نسخة بدون إنترنت</span>
          </button>
        </section>

        {/* Separated Destructive Zone */}
        <section className="rounded-2xl border border-[var(--err-bg)] bg-[var(--surface)] p-6">
          <h2 className="m-0 mb-2 text-lg font-bold text-[var(--err-ink)]">حذف الصفحة نهائياً</h2>
          <p className="m-0 mb-4 text-sm text-[var(--ink-muted)]">
            الاسم والصورة والمشاركات والإحصاءات هتتمسح خالص ومش هنقدر نرجّعهم. الأفضل تحمّل نسخة بدون إنترنت الأول.
          </p>
          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--err-ink)] px-5 text-sm font-medium text-[var(--err-ink)]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>حذف الصفحة</span>
          </button>
        </section>
      </main>

      <Modal open={deleteModalOpen} title="تأكيد حذف الصفحة نهائياً" onClose={() => setDeleteModalOpen(false)}>
        <p className="m-0 mb-6 text-base text-[var(--ink-muted)]">
          هل أنت متأكد من حذف صفحة <strong>{data.tenant.name}</strong> وكل مشاركاتها نهائياً؟
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => setDeleteModalOpen(false)}
            className="min-h-[44px] rounded-full border border-[var(--border-control)] px-5 text-sm text-[var(--ink-muted)]"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={confirmDelete}
            className="min-h-[44px] rounded-full border border-[var(--err-ink)] bg-[var(--err-bg)] px-6 text-sm font-semibold text-[var(--err-ink)]"
          >
            {deleting ? 'جارٍ الحذف...' : 'نعم، احذف نهائياً'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
