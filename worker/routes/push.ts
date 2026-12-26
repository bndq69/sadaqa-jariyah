import { Hono } from 'hono';
import type { Env } from '../types';
import { randomId, verifySessionToken } from '../lib/crypto';
import { getCookie, isSameOrigin } from '../lib/headers';

export const pushRoutes = new Hono<{ Bindings: Env }>();

pushRoutes.get('/api/push/public-key', (c) => {
  const pub = c.env.VAPID_PUBLIC_KEY ?? '';
  if (!pub) return c.json({ enabled: false, publicKey: null });
  return c.json({ enabled: true, publicKey: pub });
});

async function resolveAuthScope(
  env: Env,
  request: Request,
  requestedScope: 'admin' | 'tenant',
): Promise<{ scope: 'admin' | 'tenant'; tenantId: string | null } | null> {
  const secret = env.SESSION_SECRET;
  if (!secret) return null;
  if (requestedScope === 'admin') {
    const p = await verifySessionToken(getCookie(request.headers.get('Cookie'), 'sj_admin_session'), secret);
    if (!p || p.scope !== 'admin') return null;
    return { scope: 'admin', tenantId: null };
  }
  const p = await verifySessionToken(getCookie(request.headers.get('Cookie'), 'sj_tenant_session'), secret);
  if (!p || p.scope !== 'tenant' || !p.tenantId) return null;
  return { scope: 'tenant', tenantId: p.tenantId };
}

function isAllowedPushEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return (
      h === 'fcm.googleapis.com' ||
      h.endsWith('.googleapis.com') ||
      h === 'updates.push.services.mozilla.com' ||
      h.endsWith('.push.services.mozilla.com') ||
      h === 'notify.windows.com' ||
      h.endsWith('.notify.windows.com') ||
      h === 'web.push.apple.com' ||
      h.endsWith('.push.apple.com')
    );
  } catch {
    return false;
  }
}

pushRoutes.post('/api/push/subscribe', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);

  let body: {
    scope?: 'admin' | 'tenant';
    subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'بيانات غير صالحة.' }, 400);
  }

  const reqScope = body.scope === 'admin' ? 'admin' : 'tenant';
  const auth = await resolveAuthScope(c.env, c.req.raw, reqScope);
  if (!auth) return c.json({ error: 'غير مصرح.' }, 401);

  const endpoint = String(body.subscription?.endpoint ?? '').trim();
  const p256dh = String(body.subscription?.keys?.p256dh ?? '').trim();
  const authKey = String(body.subscription?.keys?.auth ?? '').trim();
  if (!isAllowedPushEndpoint(endpoint) || !p256dh || !authKey) {
    return c.json({ error: 'اشتراك الإشعارات غير صالح.' }, 400);
  }

  await c.env.DB.prepare(
    `INSERT INTO push_subscriptions (id, scope, tenant_id, endpoint, p256dh, auth, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET
       scope = excluded.scope,
       tenant_id = excluded.tenant_id,
       p256dh = excluded.p256dh,
       auth = excluded.auth`,
  )
    .bind(randomId(10), auth.scope, auth.tenantId, endpoint, p256dh, authKey, new Date().toISOString())
    .run();

  return c.json({ ok: true });
});

pushRoutes.post('/api/push/unsubscribe', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  let body: { scope?: 'admin' | 'tenant'; endpoint?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'بيانات غير صالحة.' }, 400);
  }
  const reqScope = body.scope === 'admin' ? 'admin' : 'tenant';
  const auth = await resolveAuthScope(c.env, c.req.raw, reqScope);
  if (!auth) return c.json({ error: 'غير مصرح.' }, 401);

  const endpoint = String(body.endpoint ?? '').trim();
  if (!endpoint) return c.json({ ok: true });

  if (auth.scope === 'admin') {
    await c.env.DB.prepare(`DELETE FROM push_subscriptions WHERE endpoint = ? AND scope = 'admin'`)
      .bind(endpoint)
      .run();
  } else {
    await c.env.DB.prepare(
      `DELETE FROM push_subscriptions WHERE endpoint = ? AND scope = 'tenant' AND tenant_id = ?`,
    )
      .bind(endpoint, auth.tenantId)
      .run();
  }
  return c.json({ ok: true });
});
