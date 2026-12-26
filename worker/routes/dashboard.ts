import { Hono } from 'hono';
import type { Env, MemoryRow, TenantRow } from '../types';
import { randomId, signSessionToken, verifyPassword, verifySessionToken } from '../lib/crypto';
import { buildMediaUrl, bytesToDataUrl, checkRateLimit, getSiteOrigin } from '../lib/db';
import { buildSessionCookie, getCookie, isSameOrigin } from '../lib/headers';
import {
  buildWhatsAppActivationUrl,
  isValidWebPDataSize,
  validateUpdateTenantInput,
} from '../../src/shared/validation';

export const dashboardRoutes = new Hono<{ Bindings: Env }>();

function decodePhoto(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  if (dataUrl.length > 420_000) return null;
  const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  const mime = m[1];
  let bin: string;
  try {
    bin = atob(m[2]);
  } catch {
    return null;
  }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (!isValidWebPDataSize(mime, bytes.byteLength)) return null;
  return { mime, bytes };
}

async function requireTenantSession(
  env: Env,
  request: Request,
  requestedSlug: string,
): Promise<{ tenantId: string; slug: string } | null> {
  const secret = env.SESSION_SECRET;
  if (!secret) return null;
  const cookie = getCookie(request.headers.get('Cookie'), 'sj_tenant_session');
  const payload = await verifySessionToken(cookie, secret);
  if (!payload || payload.scope !== 'tenant' || !payload.tenantId || !payload.slug) return null;
  // Strictly enforce session slug matches requested route slug
  if (payload.slug !== requestedSlug.toLowerCase()) return null;
  return { tenantId: payload.tenantId, slug: payload.slug };
}

dashboardRoutes.post('/api/tenant/:slug/login', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  const slug = c.req.param('slug').trim().toLowerCase();
  const allowed = await checkRateLimit(c.env, c.req.raw, `tlogin:${slug}`, 8, 900);
  if (!allowed) return c.json({ error: 'محاولات دخول متكررة — انتظر قليلاً ثم حاول.' }, 429);

  const secret = c.env.SESSION_SECRET;
  if (!secret) return c.json({ error: 'إعدادات الأمان غير مكتملة.' }, 500);

  let body: { password?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'بيانات الدخول غير صالحة.' }, 400);
  }

  const tenant = await c.env.DB.prepare(
    `SELECT id, slug, password_hash, password_salt, status FROM tenants WHERE slug = ? AND status != 'deleted'`,
  )
    .bind(slug)
    .first<Pick<TenantRow, 'id' | 'slug' | 'password_hash' | 'password_salt' | 'status'>>();

  if (!tenant || !(await verifyPassword(String(body.password ?? ''), tenant.password_hash, tenant.password_salt))) {
    return c.json({ error: 'كلمة السر غير صحيحة.' }, 401);
  }

  const isHttps = new URL(c.req.url).protocol === 'https:';
  const token = await signSessionToken(
    { scope: 'tenant', tenantId: tenant.id, slug: tenant.slug, exp: Date.now() + 7 * 24 * 3600 * 1000 },
    secret,
  );
  c.header('Set-Cookie', buildSessionCookie('sj_tenant_session', token, 7 * 24 * 3600, isHttps));
  return c.json({ ok: true });
});

dashboardRoutes.post('/api/tenant/:slug/logout', async (c) => {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie('sj_tenant_session', '', 0, isHttps));
  return c.json({ ok: true });
});

dashboardRoutes.get('/api/tenant/:slug/me', async (c) => {
  const slug = c.req.param('slug').trim().toLowerCase();
  const sess = await requireTenantSession(c.env, c.req.raw, slug);
  if (!sess) return c.json({ error: 'يلزم تسجيل الدخول.' }, 401);

  const tenant = await c.env.DB.prepare(
    `SELECT id, slug, name, title, gender, birth_date, death_date, hijri_offset, photo_blob_id, photo_tone, status, dua_total, created_at
     FROM tenants WHERE id = ? AND status != 'deleted'`,
  )
    .bind(sess.tenantId)
    .first<
      Pick<
        TenantRow,
        | 'id'
        | 'slug'
        | 'name'
        | 'title'
        | 'gender'
        | 'birth_date'
        | 'death_date'
        | 'hijri_offset'
        | 'photo_blob_id'
        | 'photo_tone'
        | 'status'
        | 'dua_total'
        | 'created_at'
      >
    >();

  if (!tenant) return c.json({ error: 'الصفحة غير موجودة.' }, 404);

  const visitsRow = await c.env.DB.prepare(
    `SELECT COALESCE(SUM(visits), 0) AS total_visits FROM daily_metrics WHERE tenant_id = ?`,
  )
    .bind(sess.tenantId)
    .first<{ total_visits: number }>();

  const { results: memories } = await c.env.DB.prepare(
    `SELECT id, author_name, relation_tag, body, status, created_at
     FROM memories WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 200`,
  )
    .bind(sess.tenantId)
    .all<Omit<MemoryRow, 'tenant_id'>>();

  const { results: notifications } = await c.env.DB.prepare(
    `SELECT id, type, title, body, is_read, created_at
     FROM notifications WHERE scope = 'tenant' AND tenant_id = ? ORDER BY created_at DESC LIMIT 50`,
  )
    .bind(sess.tenantId)
    .all();

  const origin = getSiteOrigin(c.env, c.req.raw);
  const whatsappUrl = buildWhatsAppActivationUrl(
    c.env.PUBLIC_SUPPORT_WHATSAPP ?? '',
    tenant.name,
    tenant.slug,
    origin,
  );

  return c.json(
    {
      tenant: {
        slug: tenant.slug,
        name: tenant.name,
        title: tenant.title,
        gender: tenant.gender,
        birthDate: tenant.birth_date,
        deathDate: tenant.death_date,
        hijriOffset: tenant.hijri_offset,
        photoUrl: tenant.photo_blob_id ? buildMediaUrl(tenant.photo_blob_id) : null,
        photoTone: tenant.photo_tone,
        status: tenant.status,
        duaTotal: tenant.dua_total,
        createdAt: tenant.created_at,
      },
      stats: {
        visits: visitsRow?.total_visits ?? 0,
        duaTotal: tenant.dua_total,
        pendingMemories: (memories ?? []).filter((m) => m.status === 'pending').length,
      },
      whatsappUrl,
      memories: (memories ?? []).map((m) => ({
        id: m.id,
        authorName: m.author_name,
        relationTag: m.relation_tag,
        body: m.body,
        status: m.status,
        createdAt: m.created_at,
      })),
      notifications: notifications ?? [],
      pushConfigured: Boolean(c.env.VAPID_PUBLIC_KEY && c.env.VAPID_PRIVATE_KEY),
    },
    200,
    { 'Cache-Control': 'no-store' },
  );
});

dashboardRoutes.put('/api/tenant/:slug/profile', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  const slug = c.req.param('slug').trim().toLowerCase();
  const sess = await requireTenantSession(c.env, c.req.raw, slug);
  if (!sess) return c.json({ error: 'يلزم تسجيل الدخول.' }, 401);

  let raw: Record<string, unknown>;
  try {
    raw = await c.req.json();
  } catch {
    return c.json({ error: 'بيانات غير صالحة.' }, 400);
  }

  const parsed = validateUpdateTenantInput({
    name: String(raw.name ?? ''),
    title: String(raw.title ?? ''),
    gender: raw.gender === 'female' ? 'female' : 'male',
    birthDate: raw.birthDate ? String(raw.birthDate) : null,
    deathDate: String(raw.deathDate ?? ''),
    hijriOffset: 0,
    photoTone: raw.photoTone === 'mono' ? 'mono' : 'natural',
  });
  if (!parsed.ok) return c.json({ error: parsed.error }, 400);

  const current = await c.env.DB.prepare(`SELECT photo_blob_id FROM tenants WHERE id = ?`)
    .bind(sess.tenantId)
    .first<{ photo_blob_id: string | null }>();

  let nextPhotoId = current?.photo_blob_id ?? null;
  const nowIso = new Date().toISOString();

  if (raw.removePhoto === true && nextPhotoId) {
    await c.env.DB.prepare(`DELETE FROM media_blobs WHERE id = ? AND tenant_id = ?`)
      .bind(nextPhotoId, sess.tenantId)
      .run();
    nextPhotoId = null;
  } else if (typeof raw.photoDataUrl === 'string' && raw.photoDataUrl.length > 0) {
    const decoded = decodePhoto(raw.photoDataUrl);
    if (!decoded) return c.json({ error: 'صيغة أو حجم الصورة غير مسموح.' }, 400);
    const newId = randomId(12);
    await c.env.DB.prepare(
      `INSERT INTO media_blobs (id, tenant_id, mime_type, bytes, byte_size, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(newId, sess.tenantId, decoded.mime, decoded.bytes, decoded.bytes.byteLength, nowIso)
      .run();
    if (nextPhotoId) {
      await c.env.DB.prepare(`DELETE FROM media_blobs WHERE id = ? AND tenant_id = ?`)
        .bind(nextPhotoId, sess.tenantId)
        .run();
    }
    nextPhotoId = newId;
  }

  await c.env.DB.prepare(
    `UPDATE tenants
     SET name = ?, title = ?, gender = ?, birth_date = ?, death_date = ?, hijri_offset = ?,
         photo_blob_id = ?, photo_tone = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      parsed.data.name,
      parsed.data.title,
      parsed.data.gender,
      parsed.data.birthDate,
      parsed.data.deathDate,
      parsed.data.hijriOffset,
      nextPhotoId,
      parsed.data.photoTone,
      nowIso,
      sess.tenantId,
    )
    .run();

  return c.json({ ok: true, photoUrl: nextPhotoId ? buildMediaUrl(nextPhotoId) : null });
});

dashboardRoutes.patch('/api/tenant/:slug/memories/:memoryId', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  const slug = c.req.param('slug').trim().toLowerCase();
  const sess = await requireTenantSession(c.env, c.req.raw, slug);
  if (!sess) return c.json({ error: 'يلزم تسجيل الدخول.' }, 401);

  const memoryId = c.req.param('memoryId');
  let body: { action?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'طلب غير صالح.' }, 400);
  }

  if (body.action === 'delete') {
    await c.env.DB.prepare(`DELETE FROM memories WHERE id = ? AND tenant_id = ?`)
      .bind(memoryId, sess.tenantId)
      .run();
    return c.json({ ok: true });
  }

  const nextStatus = body.action === 'approve' ? 'approved' : body.action === 'hide' ? 'hidden' : null;
  if (!nextStatus) return c.json({ error: 'إجراء غير معروف.' }, 400);

  const res = await c.env.DB.prepare(
    `UPDATE memories SET status = ? WHERE id = ? AND tenant_id = ?`,
  )
    .bind(nextStatus, memoryId, sess.tenantId)
    .run();

  if (!res.meta.changes) return c.json({ error: 'المشاركة غير موجودة.' }, 404);
  return c.json({ ok: true, status: nextStatus });
});

dashboardRoutes.post('/api/tenant/:slug/notifications/read-all', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  const slug = c.req.param('slug').trim().toLowerCase();
  const sess = await requireTenantSession(c.env, c.req.raw, slug);
  if (!sess) return c.json({ error: 'يلزم تسجيل الدخول.' }, 401);

  await c.env.DB.prepare(
    `UPDATE notifications SET is_read = 1 WHERE scope = 'tenant' AND tenant_id = ?`,
  )
    .bind(sess.tenantId)
    .run();
  return c.json({ ok: true });
});

// Full export payload (consumed client-side to build the offline keepsake file)
dashboardRoutes.get('/api/tenant/:slug/export', async (c) => {
  const slug = c.req.param('slug').trim().toLowerCase();
  const sess = await requireTenantSession(c.env, c.req.raw, slug);
  if (!sess) return c.json({ error: 'يلزم تسجيل الدخول.' }, 401);

  const tenant = await c.env.DB.prepare(
    `SELECT slug, name, title, gender, birth_date, death_date, hijri_offset, photo_blob_id, photo_tone, dua_total, created_at
     FROM tenants WHERE id = ?`,
  )
    .bind(sess.tenantId)
    .first<Partial<TenantRow>>();
  if (!tenant) return c.json({ error: 'الصفحة غير موجودة.' }, 404);

  let photoDataUrl: string | null = null;
  if (tenant.photo_blob_id) {
    const blob = await c.env.DB.prepare(
      `SELECT mime_type, bytes FROM media_blobs WHERE id = ? AND tenant_id = ?`,
    )
      .bind(tenant.photo_blob_id, sess.tenantId)
      .first<{ mime_type: string; bytes: unknown }>();
    if (blob) photoDataUrl = bytesToDataUrl(blob.mime_type, blob.bytes);
  }

  const { results: memories } = await c.env.DB.prepare(
    `SELECT author_name, relation_tag, body, status, created_at
     FROM memories WHERE tenant_id = ? AND status = 'approved' ORDER BY created_at ASC`,
  )
    .bind(sess.tenantId)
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

// Permanent delete (cascades memories, metrics, notifications, media_blobs, push_subscriptions)
dashboardRoutes.delete('/api/tenant/:slug', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);
  const slug = c.req.param('slug').trim().toLowerCase();
  const sess = await requireTenantSession(c.env, c.req.raw, slug);
  if (!sess) return c.json({ error: 'يلزم تسجيل الدخول.' }, 401);

  await c.env.DB.prepare(`DELETE FROM tenants WHERE id = ?`).bind(sess.tenantId).run();
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie('sj_tenant_session', '', 0, isHttps));
  return c.json({ ok: true });
});
