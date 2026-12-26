import { Hono } from 'hono';
import type { Env, MemoryRow, TenantRow } from '../types';
import { constantTimeEqual, signSessionToken, verifySessionToken } from '../lib/crypto';
import { bytesToDataUrl, checkRateLimit, createNotification } from '../lib/db';
import { buildSessionCookie, getCookie, isSameOrigin } from '../lib/headers';
import { dispatchPushTickle } from '../lib/webpush';
import { validateUpdateTenantInput } from '../../src/shared/validation';

export const adminRoutes = new Hono<{ Bindings: Env }>();

async function requireAdmin(env: Env, request: Request): Promise<boolean> {
  const secret = env.SESSION_SECRET;
  if (!secret || !env.ADMIN_PASSWORD) return false;
  const cookie = getCookie(request.headers.get('Cookie'), 'sj_admin_session');
  const payload = await verifySessionToken(cookie, secret);
  return Boolean(payload && payload.scope === 'admin');
}

adminRoutes.post('/api/admin/login', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  const allowed = await checkRateLimit(c.env, c.req.raw, 'admin_login', 6, 900);
  if (!allowed) return c.json({ error: 'محاولات متكررة — انتظر قليلاً.' }, 429);

  if (!c.env.ADMIN_PASSWORD || !c.env.SESSION_SECRET) {
    return c.json({ error: 'إعدادات الدخول غير مكتملة حالياً.' }, 500);
  }

  let body: { password?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'بيانات غير صالحة.' }, 400);
  }

  if (!constantTimeEqual(String(body.password ?? ''), c.env.ADMIN_PASSWORD)) {
    return c.json({ error: 'كلمة سر الإدارة غير صحيحة.' }, 401);
  }

  const isHttps = new URL(c.req.url).protocol === 'https:';
  const token = await signSessionToken(
    { scope: 'admin', exp: Date.now() + 24 * 3600 * 1000 },
    c.env.SESSION_SECRET,
  );
  c.header('Set-Cookie', buildSessionCookie('sj_admin_session', token, 24 * 3600, isHttps));
  return c.json({ ok: true });
});

adminRoutes.post('/api/admin/logout', async (c) => {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie('sj_admin_session', '', 0, isHttps));
  return c.json({ ok: true });
});

adminRoutes.get('/api/admin/overview', async (c) => {
  if (!(await requireAdmin(c.env, c.req.raw))) {
    return c.json({ error: 'غير مصرح.' }, 401);
  }

  const counts = await c.env.DB.prepare(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_count,
       SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
       SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) AS suspended_count,
       SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) AS expired_count,
       COALESCE(SUM(dua_total), 0) AS total_duas
     FROM tenants WHERE status != 'deleted'`,
  ).first<Record<string, number>>();

  const metricsTotals = await c.env.DB.prepare(
    `SELECT COALESCE(SUM(visits), 0) AS total_visits, COALESCE(SUM(submitted_memories), 0) AS total_submitted
     FROM daily_metrics`,
  ).first<{ total_visits: number; total_submitted: number }>();

  const pendingMem = await c.env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM memories WHERE status = 'pending'`,
  ).first<{ cnt: number }>();

  const { results: dailySeries } = await c.env.DB.prepare(
    `SELECT day_iso, SUM(visits) AS visits, SUM(dua_taps) AS dua_taps, SUM(submitted_memories) AS submitted_memories
     FROM daily_metrics
     GROUP BY day_iso
     ORDER BY day_iso DESC
     LIMIT 14`,
  ).all<{ day_iso: string; visits: number; dua_taps: number; submitted_memories: number }>();

  const { results: tenants } = await c.env.DB.prepare(
    `SELECT
       t.id, t.slug, t.name, t.title, t.gender, t.birth_date, t.death_date, t.hijri_offset,
       t.photo_blob_id, t.photo_tone, t.status, t.plan_type, t.expires_at, t.paid_at,
       t.dua_total, t.created_at, t.activated_at,
       COALESCE((SELECT SUM(dm.visits) FROM daily_metrics dm WHERE dm.tenant_id = t.id), 0) AS visits,
       COALESCE((SELECT COUNT(*) FROM memories m WHERE m.tenant_id = t.id AND m.status = 'approved'), 0) AS approved_memories,
       COALESCE((SELECT COUNT(*) FROM memories m WHERE m.tenant_id = t.id AND m.status = 'pending'), 0) AS pending_memories
     FROM tenants t
     WHERE t.status != 'deleted'
     ORDER BY t.created_at DESC
     LIMIT 200`,
  ).all();

  const { results: pendingMemories } = await c.env.DB.prepare(
    `SELECT m.id, m.tenant_id, m.author_name, m.relation_tag, m.body, m.status, m.created_at, t.name AS tenant_name, t.slug AS tenant_slug
     FROM memories m
     INNER JOIN tenants t ON t.id = m.tenant_id
     WHERE m.status = 'pending'
     ORDER BY m.created_at DESC
     LIMIT 100`,
  ).all();

  const { results: recentMemories } = await c.env.DB.prepare(
    `SELECT m.id, m.tenant_id, m.author_name, m.relation_tag, m.body, m.status, m.created_at, t.name AS tenant_name, t.slug AS tenant_slug
     FROM memories m
     INNER JOIN tenants t ON t.id = m.tenant_id
     ORDER BY m.created_at DESC
     LIMIT 100`,
  ).all();

  const { results: notifications } = await c.env.DB.prepare(
    `SELECT id, type, title, body, link_path, is_read, created_at
     FROM notifications WHERE scope = 'admin' ORDER BY created_at DESC LIMIT 60`,
  ).all();

  return c.json(
    {
      kpis: {
        total: counts?.total ?? 0,
        active: counts?.active_count ?? 0,
        pending: counts?.pending_count ?? 0,
        suspended: counts?.suspended_count ?? 0,
        expired: counts?.expired_count ?? 0,
        visits: metricsTotals?.total_visits ?? 0,
        duas: counts?.total_duas ?? 0,
        pendingMemories: pendingMem?.cnt ?? 0,
      },
      dailySeries: (dailySeries ?? []).reverse(),
      tenants: tenants ?? [],
      pendingMemories: pendingMemories ?? [],
      recentMemories: recentMemories ?? [],
      notifications: notifications ?? [],
      pushConfigured: Boolean(c.env.VAPID_PUBLIC_KEY && c.env.VAPID_PRIVATE_KEY),
    },
    200,
    { 'Cache-Control': 'no-store' },
  );
});

adminRoutes.patch('/api/admin/tenants/:id', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  if (!(await requireAdmin(c.env, c.req.raw))) return c.json({ error: 'غير مصرح.' }, 401);

  const id = c.req.param('id');
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'بيانات غير صالحة.' }, 400);
  }

  const nowIso = new Date().toISOString();

  if (typeof body.status === 'string') {
    const allowed = new Set(['pending', 'active', 'suspended', 'expired']);
    if (!allowed.has(body.status)) return c.json({ error: 'حالة غير صالحة.' }, 400);

    const existing = await c.env.DB.prepare(`SELECT id, slug, name, status FROM tenants WHERE id = ?`)
      .bind(id)
      .first<Pick<TenantRow, 'id' | 'slug' | 'name' | 'status'>>();
    if (!existing) return c.json({ error: 'الصفحة غير موجودة.' }, 404);

    await c.env.DB.prepare(
      `UPDATE tenants
       SET status = ?, updated_at = ?, activated_at = CASE WHEN ? = 'active' AND activated_at IS NULL THEN ? ELSE activated_at END
       WHERE id = ?`,
    )
      .bind(body.status, nowIso, body.status, nowIso, id)
      .run();

    if (existing.status !== 'active' && body.status === 'active') {
      await createNotification(c.env, {
        scope: 'tenant',
        tenantId: existing.id,
        type: 'activated',
        title: 'تم تفعيل الصفحة',
        body: `صفحة "${existing.name}" أصبحت مفعّلة وجاهزة للمشاركة.`,
        linkPath: `/${existing.slug}/dashboard`,
      });
      c.executionCtx.waitUntil(dispatchPushTickle(c.env, 'tenant', existing.id));
    }
    return c.json({ ok: true, status: body.status });
  }

  const parsed = validateUpdateTenantInput({
    name: String(body.name ?? ''),
    title: String(body.title ?? ''),
    gender: body.gender === 'female' ? 'female' : 'male',
    birthDate: body.birthDate ? String(body.birthDate) : null,
    deathDate: String(body.deathDate ?? ''),
    hijriOffset: 0,
    photoTone: body.photoTone === 'mono' ? 'mono' : 'natural',
  });
  if (!parsed.ok) return c.json({ error: parsed.error }, 400);

  const updated = await c.env.DB.prepare(
    `UPDATE tenants
     SET name = ?, title = ?, gender = ?, birth_date = ?, death_date = ?, hijri_offset = ?, photo_tone = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      parsed.data.name,
      parsed.data.title,
      parsed.data.gender,
      parsed.data.birthDate,
      parsed.data.deathDate,
      parsed.data.hijriOffset,
      parsed.data.photoTone,
      nowIso,
      id,
    )
    .run();

  if ((updated.meta?.changes ?? 0) === 0) {
    return c.json({ error: 'الصفحة غير موجودة.' }, 404);
  }

  return c.json({ ok: true });
});

adminRoutes.get('/api/admin/tenants/:id/export', async (c) => {
  if (!(await requireAdmin(c.env, c.req.raw))) return c.json({ error: 'غير مصرح.' }, 401);
  const id = c.req.param('id');
  const tenant = await c.env.DB.prepare(
    `SELECT id, slug, name, title, gender, birth_date, death_date, hijri_offset, photo_blob_id, photo_tone, dua_total, created_at
     FROM tenants WHERE id = ?`,
  )
    .bind(id)
    .first<Partial<TenantRow>>();
  if (!tenant) return c.json({ error: 'الصفحة غير موجودة.' }, 404);

  let photoDataUrl: string | null = null;
  if (tenant.photo_blob_id) {
    const blob = await c.env.DB.prepare(
      `SELECT mime_type, bytes FROM media_blobs WHERE id = ? AND tenant_id = ?`,
    )
      .bind(tenant.photo_blob_id, id)
      .first<{ mime_type: string; bytes: unknown }>();
    if (blob) photoDataUrl = bytesToDataUrl(blob.mime_type, blob.bytes);
  }

  const { results: memories } = await c.env.DB.prepare(
    `SELECT author_name, relation_tag, body, status, created_at
     FROM memories WHERE tenant_id = ? AND status = 'approved' ORDER BY created_at ASC`,
  )
    .bind(id)
    .all<Pick<MemoryRow, 'author_name' | 'relation_tag' | 'body' | 'status' | 'created_at'>>();

  return c.json(
    {
      name: tenant.name,
      title: tenant.title ?? '',
      gender: tenant.gender,
      birthDate: tenant.birth_date ?? null,
      deathDate: tenant.death_date,
      hijriOffset: tenant.hijri_offset ?? 0,
      photoTone: tenant.photo_tone ?? 'natural',
      photoDataUrl,
      duaTotal: tenant.dua_total ?? 0,
      memories: (memories ?? []).map((m) => ({
        authorName: m.author_name,
        relationTag: m.relation_tag,
        body: m.body,
        createdAt: m.created_at,
      })),
      exportedAtIso: new Date().toISOString(),
    },
    200,
    { 'Cache-Control': 'no-store' },
  );
});

adminRoutes.delete('/api/admin/tenants/:id', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  if (!(await requireAdmin(c.env, c.req.raw))) return c.json({ error: 'غير مصرح.' }, 401);
  const id = c.req.param('id');
  const deleted = await c.env.DB.prepare(`DELETE FROM tenants WHERE id = ?`).bind(id).run();
  if ((deleted.meta?.changes ?? 0) === 0) {
    return c.json({ error: 'الصفحة غير موجودة.' }, 404);
  }
  return c.json({ ok: true });
});

adminRoutes.patch('/api/admin/memories/:memoryId', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  if (!(await requireAdmin(c.env, c.req.raw))) return c.json({ error: 'غير مصرح.' }, 401);

  const memoryId = c.req.param('memoryId');
  let body: { action?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'بيانات غير صالحة.' }, 400);
  }

  if (body.action === 'delete') {
    await c.env.DB.prepare(`DELETE FROM memories WHERE id = ?`).bind(memoryId).run();
    return c.json({ ok: true });
  }
  const nextStatus = body.action === 'approve' ? 'approved' : body.action === 'hide' ? 'hidden' : null;
  if (!nextStatus) return c.json({ error: 'إجراء غير معروف.' }, 400);

  await c.env.DB.prepare(`UPDATE memories SET status = ? WHERE id = ?`).bind(nextStatus, memoryId).run();
  return c.json({ ok: true, status: nextStatus });
});

adminRoutes.post('/api/admin/notifications/read-all', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  if (!(await requireAdmin(c.env, c.req.raw))) return c.json({ error: 'غير مصرح.' }, 401);
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE scope = 'admin'`).run();
  return c.json({ ok: true });
});
