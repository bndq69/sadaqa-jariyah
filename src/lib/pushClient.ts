function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function isIosSafariWithoutStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export function supportsWebPush(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

const PUSH_META_CACHE = 'sj-push-meta-v1';
const PUSH_TARGET_KEY = '/__sj_push_target';

async function savePushTargetPath(targetPath: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const safePath = targetPath.startsWith('/') && !targetPath.startsWith('//') ? targetPath : '/';
    const cache = await caches.open(PUSH_META_CACHE);
    await cache.put(PUSH_TARGET_KEY, new Response(safePath, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
  } catch {
    // Best-effort local routing hint; never blocks subscription.
  }
}

async function clearPushTargetPath(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(PUSH_META_CACHE);
    await cache.delete(PUSH_TARGET_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function subscribeWebPush(scope: 'admin' | 'tenant'): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!supportsWebPush()) {
    return {
      ok: false,
      error: isIosSafariWithoutStandalone()
        ? 'على آيفون، ضيف الموقع للشاشة الرئيسية الأول عشان توصلك الإشعارات.'
        : 'متصفحك الحالي مش بيدعم إشعارات الجهاز.',
    };
  }

  const keyRes = await fetch('/api/push/public-key');
  const keyData = (await keyRes.json()) as { enabled?: boolean; publicKey?: string | null };
  if (!keyData.enabled || !keyData.publicKey) {
    return { ok: false, error: 'إشعارات المتصفح غير متاحة حالياً — التنبيهات داخل اللوحة تعمل طبيعياً.' };
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    return { ok: false, error: 'لم يتم منح إذن الإشعارات في المتصفح.' };
  }

  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyData.publicKey).buffer as ArrayBuffer,
    }));

  const json = sub.toJSON();
  const saveRes = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope, subscription: json }),
  });

  if (!saveRes.ok) {
    return { ok: false, error: 'تعذّر حفظ اشتراك الإشعارات — حاول مرة أخرى.' };
  }

  const targetPath = scope === 'admin' ? '/admin' : window.location.pathname || '/';
  await savePushTargetPath(targetPath);
  return { ok: true };
}

export async function unsubscribeWebPush(scope: 'admin' | 'tenant'): Promise<void> {
  if (!supportsWebPush()) return;
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await fetch('/api/push/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope, endpoint: sub.endpoint }),
  }).catch(() => undefined);
  await clearPushTargetPath();
  await sub.unsubscribe().catch(() => undefined);
}
