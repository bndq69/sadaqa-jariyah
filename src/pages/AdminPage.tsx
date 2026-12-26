import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  EyeOff,
  Loader2,
  LogOut,
  PauseCircle,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import { DashboardSkeleton } from '../components/Skeleton';
import { Modal } from '../components/Modal';
import { NotificationPanel, type NotificationItem } from '../components/NotificationPanel';
import { formatMonthYearArabic, type Gender } from '../shared/dates';
import { buildKeepsakeHtml, type KeepsakeInput } from '../shared/keepsake';
import type { PhotoTone, TenantStatus } from '../shared/validation';

interface AdminTenant {
  id: string;
  slug: string;
  name: string;
  title: string;
  gender: Gender;
  birth_date: string | null;
  death_date: string;
  photo_tone: PhotoTone;
  status: TenantStatus;
  plan_type: string;
  expires_at: string | null;
  paid_at: string | null;
  dua_total: number;
  visits: number;
  approved_memories: number;
  pending_memories: number;
  created_at: string;
  activated_at: string | null;
}

interface AdminMemory {
  id: string;
  tenant_name: string;
  tenant_slug: string;
  author_name: string;
  relation_tag: string;
  body: string;
  status: 'pending' | 'approved' | 'hidden';
  created_at: string;
}

interface AdminOverview {
  kpis: {
    total: number;
    active: number;
    pending: number;
    suspended: number;
    expired: number;
    visits: number;
    duas: number;
    pendingMemories: number;
  };
  dailySeries: Array<{ day_iso: string; visits: number; dua_taps: number; submitted_memories: number }>;
  tenants: AdminTenant[];
  pendingMemories: AdminMemory[];
  recentMemories: AdminMemory[];
  notifications: NotificationItem[];
  pushConfigured: boolean;
}

interface EditDraft {
  id: string;
  name: string;
  title: string;
  gender: Gender;
  birthDate: string;
  deathDate: string;
  photoTone: PhotoTone;
}

export function AdminPage() {
  const [phase, setPhase] = useState<'loading' | 'login' | 'ready' | 'error'>('loading');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [pw, setPw] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [filter, setFilter] = useState<'all' | TenantStatus>('all');
  const [memFilter, setMemFilter] = useState<'pending' | 'approved' | 'hidden' | 'all'>('pending');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminTenant | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [editErr, setEditErr] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const load = async () => {
    setPhase('loading');
    try {
      const res = await fetch('/api/admin/overview');
      if (res.status === 401) {
        setPhase('login');
        return;
      }
      if (!res.ok) {
        setPhase('error');
        return;
      }
      setData((await res.json()) as AdminOverview);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginErr('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pw }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setLoginErr(json.error ?? 'كلمة السر غير صحيحة.');
        return;
      }
      setPw('');
      await load();
    } catch {
      setLoginErr('تعذّر الاتصال حالياً.');
    } finally {
      setLoginBusy(false);
    }
  };

  const setTenantStatus = async (id: string, status: TenantStatus) => {
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/tenants/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        setNotice({ kind: 'err', text: 'تعذّر تحديث حالة الصفحة.' });
        return;
      }
      setNotice({ kind: 'ok', text: status === 'active' ? 'تم تفعيل الصفحة وإشعار الأسرة.' : 'تم تحديث الحالة.' });
      await load();
    } catch {
      setNotice({ kind: 'err', text: 'تعذّر الاتصال حالياً.' });
    }
  };

  const openEdit = (t: AdminTenant) => {
    setEditErr('');
    setEditDraft({
      id: t.id,
      name: t.name,
      title: t.title ?? '',
      gender: t.gender,
      birthDate: t.birth_date ?? '',
      deathDate: t.death_date ?? '',
      photoTone: t.photo_tone ?? 'natural',
    });
  };

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editDraft) return;
    setEditBusy(true);
    setEditErr('');
    try {
      const res = await fetch(`/api/admin/tenants/${encodeURIComponent(editDraft.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editDraft.name,
          title: editDraft.title,
          gender: editDraft.gender,
          birthDate: editDraft.birthDate || null,
          deathDate: editDraft.deathDate,
          photoTone: editDraft.photoTone,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setEditErr(json.error ?? 'تعذّر حفظ التعديلات.');
        return;
      }
      setEditDraft(null);
      setNotice({ kind: 'ok', text: 'تم حفظ تعديلات الصفحة.' });
      await load();
    } catch {
      setEditErr('تعذّر الاتصال حالياً.');
    } finally {
      setEditBusy(false);
    }
  };

  const downloadTenantCopy = async (t: AdminTenant) => {
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/tenants/${encodeURIComponent(t.id)}/export`);
      if (!res.ok) {
        setNotice({ kind: 'err', text: 'تعذّر تحميل النسخة.' });
        return;
      }
      const payload = (await res.json()) as KeepsakeInput;
      const content = buildKeepsakeHtml({ ...payload, hijriOffset: 0 });
      const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sadaqa-jariyah-${t.slug}.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice({ kind: 'ok', text: 'تم تحميل نسخة الحفظ.' });
    } catch {
      setNotice({ kind: 'err', text: 'تعذّر تحميل النسخة.' });
    }
  };

  const moderateMemory = async (id: string, action: 'approve' | 'hide' | 'delete') => {
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/memories/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        setNotice({ kind: 'err', text: 'تعذّر معالجة المشاركة.' });
        return;
      }
      const okMsg =
        action === 'approve'
          ? 'تم اعتماد المشاركة.'
          : action === 'hide'
            ? 'تم إخفاء المشاركة.'
            : 'تم حذف المشاركة.';
      setNotice({ kind: 'ok', text: okMsg });
      await load();
    } catch {
      setNotice({ kind: 'err', text: 'تعذّر الاتصال حالياً.' });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/tenants/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setDeleteTarget(null);
        setNotice({ kind: 'err', text: 'تعذّر حذف الصفحة — حاول مرة تانية.' });
        return;
      }
      setDeleteTarget(null);
      setNotice({ kind: 'ok', text: 'تم حذف الصفحة نهائياً.' });
      await load();
    } catch {
      setDeleteTarget(null);
      setNotice({ kind: 'err', text: 'تعذّر الاتصال حالياً.' });
    } finally {
      setDeleteBusy(false);
    }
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
            <h1 className="font-serif-ar m-0 mb-2 text-2xl font-bold text-[var(--ink)]">إدارة المنصة</h1>
            <p className="m-0 text-sm text-[var(--ink-muted)]">دخول مخصص لإدارة منصة صدقة جارية.</p>
          </div>
          <div className="grid gap-2">
            <label htmlFor="admin-pw" className="text-sm font-medium text-[var(--ink-muted)]">
              كلمة سر الإدارة
            </label>
            <input
              id="admin-pw"
              type="password"
              required
              autoComplete="current-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
            />
          </div>
          {loginErr && (
            <div role="alert" className="flex items-start gap-2 rounded-[10px] bg-[var(--err-bg)] px-4 py-3 text-sm text-[var(--err-ink)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{loginErr}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={loginBusy}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] text-base font-bold text-[var(--gold-ink)]"
          >
            {loginBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>دخول الإدارة</span>
          </button>
          <div className="text-center">
            <Link to="/" className="inline-flex min-h-[44px] items-center text-sm text-[var(--ink-soft)] no-underline hover:text-[var(--gold)]">
              العودة للرئيسية
            </Link>
          </div>
        </form>
      </div>
    );
  }

  if (phase === 'error' || !data) {
    return (
      <div className="ambient-bg flex min-h-screen items-center justify-center px-4">
        <div className="max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <h1 className="font-serif-ar m-0 mb-3 text-2xl font-bold text-[var(--ink)]">تعذّر تحميل لوحة الإدارة</h1>
          <button
            type="button"
            onClick={load}
            className="min-h-[44px] rounded-full border border-[var(--gold)] px-6 text-sm font-semibold text-[var(--gold)]"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  const maxVisit = Math.max(1, ...data.dailySeries.map((d) => d.visits));
  const filteredTenants = data.tenants.filter((t) => {
    if (filter !== 'all' && t.status !== filter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q);
  });
  const allMemories = data.recentMemories ?? data.pendingMemories ?? [];
  const filteredMemories = allMemories.filter((m) =>
    memFilter === 'all' ? true : m.status === memFilter,
  );

  return (
    <div className="ambient-bg min-h-screen">
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-6">
          <div>
            <h1 className="font-serif-ar m-0 mb-1 text-3xl font-bold text-[var(--ink)]">لوحة إدارة صدقة جارية</h1>
            <p className="m-0 text-sm text-[var(--ink-muted)]">تحكم كامل في الصفحات والزيارات المجمّعة والمشاركات.</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await fetch('/api/admin/logout', { method: 'POST' });
              setData(null);
              setPhase('login');
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>خروج</span>
          </button>
        </header>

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

        {/* KPI Overview */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-4" aria-label="ملخص الأرقام">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="m-0 text-sm text-[var(--ink-soft)]">إجمالي الصفحات</p>
            <p className="tabular-nums m-0 mt-1 text-3xl font-bold text-[var(--ink)]">{data.kpis.total}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="m-0 text-sm text-[var(--ink-soft)]">مفعّلة</p>
            <p className="tabular-nums m-0 mt-1 text-3xl font-bold text-[var(--ok-ink)]">{data.kpis.active}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="m-0 text-sm text-[var(--ink-soft)]">بانتظار التفعيل</p>
            <p className="tabular-nums m-0 mt-1 text-3xl font-bold text-[var(--warn-ink)]">{data.kpis.pending}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="m-0 text-sm text-[var(--ink-soft)]">إجمالي الزيارات</p>
            <p className="tabular-nums m-0 mt-1 text-3xl font-bold text-[var(--gold)]">{data.kpis.visits}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="m-0 text-sm text-[var(--ink-soft)]">إجمالي الدعوات</p>
            <p className="tabular-nums m-0 mt-1 text-3xl font-bold text-[var(--gold)]">{data.kpis.duas}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="m-0 text-sm text-[var(--ink-soft)]">موقوفة</p>
            <p className="tabular-nums m-0 mt-1 text-3xl font-bold text-[var(--err-ink)]">{data.kpis.suspended}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="m-0 text-sm text-[var(--ink-soft)]">مشاركات معلّقة</p>
            <p className="tabular-nums m-0 mt-1 text-3xl font-bold text-[var(--warn-ink)]">{data.kpis.pendingMemories}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="m-0 text-sm text-[var(--ink-soft)]">منتهية</p>
            <p className="tabular-nums m-0 mt-1 text-3xl font-bold text-[var(--ink-muted)]">{data.kpis.expired}</p>
          </div>
        </section>

        {/* Lightweight Daily Aggregated Visits Chart */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="m-0 mb-4 text-lg font-bold text-[var(--ink)]">الزيارات اليومية المجمّعة (آخر 14 يوماً)</h2>
          {data.dailySeries.length === 0 ? (
            <p className="m-0 py-4 text-center text-sm text-[var(--ink-soft)]">لا توجد زيارات مسجّلة بعد.</p>
          ) : (
            <div className="grid gap-3">
              {data.dailySeries.map((d) => (
                <div key={d.day_iso} className="grid grid-cols-[100px_1fr_auto] items-center gap-3 text-sm">
                  <span className="tabular-nums text-[var(--ink-soft)]" dir="ltr">{d.day_iso}</span>
                  <div className="h-3 overflow-hidden rounded-full bg-[var(--bg)]">
                    <div
                      className="h-full rounded-full bg-[var(--gold)]"
                      style={{ width: `${Math.max(4, (d.visits / maxVisit) * 100)}%` }}
                    />
                  </div>
                  <span className="tabular-nums whitespace-nowrap text-[var(--ink)]">
                    {d.visits} زيارة · {d.dua_taps} دعوة
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Tenants List + Search/Filter */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <h2 className="m-0 text-lg font-bold text-[var(--ink)]">الصفحات</h2>
            <div className="relative w-full md:max-w-xs">
              <label htmlFor="admin-search" className="sr-only">بحث بالاسم أو الرابط</label>
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-soft)]" aria-hidden="true" />
              <input
                id="admin-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالاسم أو الرابط..."
                className="min-h-[44px] w-full rounded-full border border-[var(--border-control)] bg-[var(--bg)] pe-4 ps-10 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)]"
              />
            </div>
          </div>

          <div className="mb-6 flex flex-wrap gap-2">
            {(['all', 'pending', 'active', 'suspended', 'expired'] as const).map((st) => (
              <button
                key={st}
                type="button"
                aria-pressed={filter === st}
                onClick={() => setFilter(st)}
                className={`min-h-[44px] rounded-full border px-4 text-sm ${
                  filter === st
                    ? 'border-[var(--gold)] bg-[var(--gold-soft)] font-semibold text-[var(--gold)]'
                    : 'border-[var(--border-control)] text-[var(--ink-muted)]'
                }`}
              >
                {st === 'all'
                  ? 'الكل'
                  : st === 'pending'
                    ? 'معلّقة'
                    : st === 'active'
                      ? 'مفعّلة'
                      : st === 'suspended'
                        ? 'موقوفة'
                        : 'منتهية'}
              </button>
            ))}
          </div>

          {filteredTenants.length === 0 ? (
            <p className="m-0 py-6 text-center text-sm text-[var(--ink-soft)]">لا توجد صفحات مطابقة للبحث.</p>
          ) : (
            <div className="grid gap-4">
              {filteredTenants.map((t) => (
                <article key={t.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="m-0 text-base font-bold text-[var(--ink)]">{t.name}</h3>
                      <p className="m-0 mt-1 text-sm text-[var(--ink-soft)]" dir="ltr">
                        /{t.slug}
                      </p>
                    </div>
                    <span
                      className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium ${
                        t.status === 'active'
                          ? 'bg-[var(--ok-bg)] text-[var(--ok-ink)]'
                          : t.status === 'pending'
                            ? 'bg-[var(--warn-bg)] text-[var(--warn-ink)]'
                            : 'bg-[var(--err-bg)] text-[var(--err-ink)]'
                      }`}
                    >
                      {t.status === 'active' ? 'مفعّلة' : t.status === 'pending' ? 'قيد التفعيل' : t.status === 'suspended' ? 'موقوفة' : 'منتهية'}
                    </span>
                  </div>

                  <div className="tabular-nums mb-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[var(--ink-muted)]">
                    <span>الزيارات: {t.visits}</span>
                    <span>الدعوات: {t.dua_total}</span>
                    <span>معتمدة: {t.approved_memories}</span>
                    <span>معلّقة: {t.pending_memories}</span>
                    <span>أُنشئت: {formatMonthYearArabic(t.created_at)}</span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {t.status !== 'active' && (
                      <button
                        type="button"
                        onClick={() => setTenantStatus(t.id, 'active')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--ok-ink)] px-4 text-sm font-medium text-[var(--ok-ink)]"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>تفعيل</span>
                      </button>
                    )}
                    {t.status === 'active' && (
                      <>
                        <a
                          href={`/${t.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)] no-underline"
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          <span>فتح</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setTenantStatus(t.id, 'suspended')}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--warn-ink)] px-4 text-sm text-[var(--warn-ink)]"
                        >
                          <PauseCircle className="h-4 w-4" aria-hidden="true" />
                          <span>إيقاف</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>تعديل</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadTenantCopy(t)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)]"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>تحميل نسخة بدون إنترنت</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(t)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--err-ink)] px-4 text-sm text-[var(--err-ink)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>حذف</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Global Memories Moderation */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="m-0 mb-4 text-lg font-bold text-[var(--ink)]">مشاركات الذكريات عبر المنصة</h2>
          <div className="mb-5 flex flex-wrap gap-2">
            {(['pending', 'approved', 'hidden', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                aria-pressed={memFilter === st}
                onClick={() => setMemFilter(st)}
                className={`min-h-[44px] rounded-full border px-4 text-sm ${
                  memFilter === st
                    ? 'border-[var(--gold)] bg-[var(--gold-soft)] font-semibold text-[var(--gold)]'
                    : 'border-[var(--border-control)] text-[var(--ink-muted)]'
                }`}
              >
                {st === 'pending' ? 'معلّقة' : st === 'approved' ? 'معتمدة' : st === 'hidden' ? 'مخفية' : 'الكل'}
              </button>
            ))}
          </div>
          {filteredMemories.length === 0 ? (
            <p className="m-0 py-4 text-center text-sm text-[var(--ink-soft)]">لا توجد مشاركات في هذا القسم حالياً.</p>
          ) : (
            <div className="grid gap-4">
              {filteredMemories.map((m) => (
                <article key={m.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-[var(--ink)]">{m.author_name}</strong>
                      <span className="text-[var(--gold)]">← {m.tenant_name}</span>
                      <span
                        className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs ${
                          m.status === 'approved'
                            ? 'bg-[var(--ok-bg)] text-[var(--ok-ink)]'
                            : m.status === 'pending'
                              ? 'bg-[var(--warn-bg)] text-[var(--warn-ink)]'
                              : 'bg-[var(--err-bg)] text-[var(--err-ink)]'
                        }`}
                      >
                        {m.status === 'approved' ? 'معتمدة' : m.status === 'pending' ? 'معلّقة' : 'مخفية'}
                      </span>
                    </div>
                    <span className="tabular-nums text-[var(--ink-soft)]">{formatMonthYearArabic(m.created_at)}</span>
                  </div>
                  <p className="m-0 mb-3 text-base text-[var(--ink)]">{m.body}</p>
                  <div className="flex flex-wrap gap-2">
                    {m.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => moderateMemory(m.id, 'approve')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--ok-ink)] px-4 text-sm text-[var(--ok-ink)]"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>اعتماد</span>
                      </button>
                    )}
                    {m.status !== 'hidden' && (
                      <button
                        type="button"
                        onClick={() => moderateMemory(m.id, 'hide')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--warn-ink)] px-4 text-sm text-[var(--warn-ink)]"
                      >
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                        <span>إخفاء</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => moderateMemory(m.id, 'delete')}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--err-ink)] px-4 text-sm text-[var(--err-ink)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>حذف</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <NotificationPanel
          scope="admin"
          notifications={data.notifications}
          pushConfigured={data.pushConfigured}
          onMarkAllRead={async () => {
            await fetch('/api/admin/notifications/read-all', { method: 'POST' });
            await load();
          }}
        />
      </main>

      <Modal open={Boolean(editDraft)} title="تعديل بيانات الصفحة" onClose={() => setEditDraft(null)}>
        {editDraft && (
          <form onSubmit={saveEdit} className="grid gap-4">
            <div className="grid gap-1.5">
              <label htmlFor="admin-edit-name" className="text-sm font-medium text-[var(--ink-muted)]">
                الاسم
              </label>
              <input
                id="admin-edit-name"
                type="text"
                required
                value={editDraft.name}
                onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
              />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="admin-edit-title" className="text-sm font-medium text-[var(--ink-muted)]">
                سطر تعريفي اختياري
              </label>
              <input
                id="admin-edit-title"
                type="text"
                value={editDraft.title}
                onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 text-base text-[var(--ink)]"
              />
            </div>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium text-[var(--ink-muted)]">الصيغة</span>
              <div className="flex flex-wrap gap-2">
                {(['male', 'female'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={editDraft.gender === g}
                    onClick={() => setEditDraft({ ...editDraft, gender: g })}
                    className={`min-h-[44px] rounded-full border px-4 text-sm ${
                      editDraft.gender === g
                        ? 'border-[var(--gold)] bg-[var(--gold-soft)] font-semibold text-[var(--gold)]'
                        : 'border-[var(--border-control)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {g === 'male' ? 'رحمه الله' : 'رحمها الله'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <label htmlFor="admin-edit-birth" className="text-sm font-medium text-[var(--ink-muted)]">
                  تاريخ الميلاد (اختياري)
                </label>
                <input
                  id="admin-edit-birth"
                  type="date"
                  value={editDraft.birthDate}
                  onChange={(e) => setEditDraft({ ...editDraft, birthDate: e.target.value })}
                  className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-base text-[var(--ink)]"
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="admin-edit-death" className="text-sm font-medium text-[var(--ink-muted)]">
                  تاريخ الوفاة
                </label>
                <input
                  id="admin-edit-death"
                  type="date"
                  required
                  value={editDraft.deathDate}
                  onChange={(e) => setEditDraft({ ...editDraft, deathDate: e.target.value })}
                  className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-base text-[var(--ink)]"
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium text-[var(--ink-muted)]">مظهر الصورة</span>
              <div className="flex flex-wrap gap-2">
                {(['natural', 'mono'] as const).map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    aria-pressed={editDraft.photoTone === tone}
                    onClick={() => setEditDraft({ ...editDraft, photoTone: tone })}
                    className={`min-h-[44px] rounded-full border px-4 text-sm ${
                      editDraft.photoTone === tone
                        ? 'border-[var(--gold)] bg-[var(--gold-soft)] font-semibold text-[var(--gold)]'
                        : 'border-[var(--border-control)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {tone === 'natural' ? 'ملوّنة' : 'أبيض وأسود'}
                  </button>
                ))}
              </div>
            </div>
            {editErr && (
              <div role="alert" className="flex items-start gap-2 rounded-[10px] bg-[var(--err-bg)] px-4 py-3 text-sm text-[var(--err-ink)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{editErr}</span>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditDraft(null)}
                className="min-h-[44px] rounded-full border border-[var(--border-control)] px-5 text-sm text-[var(--ink-muted)]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] px-6 text-sm font-bold text-[var(--gold-ink)]"
              >
                {editBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>حفظ التعديلات</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={Boolean(deleteTarget)} title="تأكيد حذف الصفحة" onClose={() => setDeleteTarget(null)}>
        <p className="m-0 mb-6 text-base text-[var(--ink-muted)]">
          هل أنت متأكد من حذف صفحة <strong>{deleteTarget?.name}</strong> وجميع بياناتها نهائياً؟
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={deleteBusy}
            onClick={() => setDeleteTarget(null)}
            className="min-h-[44px] rounded-full border border-[var(--border-control)] px-5 text-sm text-[var(--ink-muted)]"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={deleteBusy}
            onClick={confirmDelete}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--err-ink)] bg-[var(--err-bg)] px-6 text-sm font-semibold text-[var(--err-ink)]"
          >
            {deleteBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>حذف نهائي</span>
          </button>
        </div>
      </Modal>
    </div>
  );
}
