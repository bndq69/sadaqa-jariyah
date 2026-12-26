import { useEffect, useState } from 'react';
import { Bell, BellOff, CheckCheck, AlertCircle, Check } from 'lucide-react';
import {
  isIosSafariWithoutStandalone,
  subscribeWebPush,
  supportsWebPush,
  unsubscribeWebPush,
} from '../lib/pushClient';
import { formatMonthYearArabic } from '../shared/dates';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  is_read: number;
  created_at: string;
  link_path?: string;
}

interface NotificationPanelProps {
  scope: 'admin' | 'tenant';
  notifications: NotificationItem[];
  pushConfigured: boolean;
  onMarkAllRead: () => Promise<void>;
  readOnlyDemo?: boolean;
}

export function NotificationPanel({
  scope,
  notifications,
  pushConfigured,
  onMarkAllRead,
  readOnlyDemo = false,
}: NotificationPanelProps) {
  const [pushState, setPushState] = useState<'idle' | 'enabled' | 'busy'>('idle');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  useEffect(() => {
    if (readOnlyDemo || !pushConfigured || !supportsWebPush()) return;
    let active = true;
    navigator.serviceWorker
      .getRegistration('/sw.js')
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => {
        if (active && sub) setPushState('enabled');
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pushConfigured, readOnlyDemo]);

  const enablePush = async () => {
    if (readOnlyDemo) {
      setMsg({ kind: 'ok', text: 'معاينة فقط — في لوحتك الفعلية يطلب المتصفح إذن الإشعارات.' });
      return;
    }
    setPushState('busy');
    setMsg(null);
    const res = await subscribeWebPush(scope);
    if (res.ok) {
      setPushState('enabled');
      setMsg({ kind: 'ok', text: 'تم تفعيل إشعارات المتصفح بنجاح.' });
    } else {
      setPushState('idle');
      setMsg({ kind: 'err', text: res.error });
    }
  };

  const disablePush = async () => {
    setPushState('busy');
    await unsubscribeWebPush(scope);
    setPushState('idle');
    setMsg({ kind: 'ok', text: 'تم إيقاف إشعارات المتصفح لهذا الجهاز.' });
  };

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-[var(--gold)]" strokeWidth={1.7} aria-hidden="true" />
          <h2 className="m-0 text-lg font-bold text-[var(--ink)]">التنبيهات</h2>
          {unreadCount > 0 && (
            <span className="tabular-nums whitespace-nowrap rounded-full bg-[var(--warn-bg)] px-3 py-1 text-sm font-medium text-[var(--warn-ink)]">
              {unreadCount} غير مقروء
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)] hover:border-[var(--gold)] hover:text-[var(--ink)]"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span>تحديد الكل كمقروء</span>
            </button>
          )}
          {pushState === 'enabled' ? (
            <button
              type="button"
              onClick={disablePush}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm text-[var(--ink-muted)] hover:border-[var(--err-ink)] hover:text-[var(--err-ink)]"
            >
              <BellOff className="h-4 w-4" aria-hidden="true" />
              <span>إيقاف إشعارات المتصفح</span>
            </button>
          ) : (
            (pushConfigured || readOnlyDemo) && (
              <button
                type="button"
                disabled={pushState === 'busy'}
                onClick={enablePush}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--gold)] px-4 text-sm font-medium text-[var(--gold)] hover:bg-[var(--gold-soft)]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>تفعيل إشعارات المتصفح</span>
              </button>
            )
          )}
        </div>
      </div>

      {!pushConfigured && !readOnlyDemo && (
        <p className="m-0 mb-4 text-sm text-[var(--ink-soft)]">
          التنبيهات بتظهرلك هنا جوه اللوحة.
        </p>
      )}
      {pushConfigured && isIosSafariWithoutStandalone() && (
        <p className="m-0 mb-4 text-sm text-[var(--warn-ink)]">
          على آيفون، ضيف الموقع للشاشة الرئيسية الأول عشان توصلك الإشعارات.
        </p>
      )}

      {msg && (
        <div
          role={msg.kind === 'err' ? 'alert' : 'status'}
          className={`mb-4 flex items-start gap-2 rounded-[10px] px-4 py-3 text-sm ${
            msg.kind === 'err'
              ? 'bg-[var(--err-bg)] text-[var(--err-ink)]'
              : 'bg-[var(--ok-bg)] text-[var(--ok-ink)]'
          }`}
        >
          {msg.kind === 'err' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {notifications.length === 0 ? (
        <p className="m-0 py-4 text-center text-sm text-[var(--ink-soft)]">لا توجد تنبيهات حالياً.</p>
      ) : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {notifications.slice(0, 15).map((n) => (
            <li
              key={n.id}
              className={`rounded-xl border px-4 py-3 ${
                n.is_read
                  ? 'border-[var(--border)] bg-[var(--bg)]'
                  : 'border-[var(--border-arch)] bg-[var(--surface-soft)]'
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong className="text-sm font-semibold text-[var(--ink)]">{n.title}</strong>
                <span className="tabular-nums text-sm text-[var(--ink-soft)]">
                  {formatMonthYearArabic(n.created_at)}
                </span>
              </div>
              <p className="m-0 mt-1 text-sm text-[var(--ink-muted)]">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
