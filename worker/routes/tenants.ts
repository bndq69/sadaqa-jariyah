import { Hono } from 'hono';
import type { Env } from '../types';
import { hashPassword, randomId, signSessionToken } from '../lib/crypto';
import { checkRateLimit, createNotification, getSiteOrigin, verifyTurnstile } from '../lib/db';
import { buildSessionCookie, isSameOrigin } from '../lib/headers';
import { dispatchPushTickle } from '../lib/webpush';
import { validateSlug } from '../../src/shared/slug';
import {
  buildWhatsAppActivationUrl,
  isValidWebPDataSize,
  validateCreateTenantInput,
} from '../../src/shared/validation';

export const tenantRoutes = new Hono<{ Bindings: Env }>();

function decodeDataUrlImage(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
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
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  if (!isValidWebPDataSize(mime, bytes.byteLength)) return null;
  return { mime, bytes };
}

// Live slug availability check
tenantRoutes.get('/api/slug-check', async (c) => {
  const allowed = await checkRateLimit(c.env, c.req.raw, 'slugcheck', 60, 600);
  if (!allowed) return c.json({ available: false, error: 'طلبات كثيرة — انتظر لحظة.' }, 429);

  const raw = c.req.query('slug') ?? '';
  const check = validateSlug(raw);
  if (!check.ok) {
    return c.json({ available: false, error: check.error });
  }
  const existing = await c.env.DB.prepare(`SELECT id FROM tenants WHERE slug = ?`)
    .bind(check.slug)
    .first<{ id: string }>();

  if (existing) {
    return c.json({ available: false, slug: check.slug, error: 'هذا الرابط مستخدم بالفعل — اختر اسماً آخر.' });
  }
  return c.json({ available: true, slug: check.slug });
});

// Create a new tenant page (starts as pending until Admin activates)
tenantRoutes.post('/api/tenants', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);

  const allowed = await checkRateLimit(c.env, c.req.raw, 'create_tenant', 5, 3600);
  if (!allowed) {
    return c.json({ error: 'تجاوزت الحد المسموح لإنشاء الصفحات حالياً — حاول لاحقاً.' }, 429);
  }

  let raw: Record<string, unknown>;
  try {
    raw = await c.req.json();
  } catch {
    return c.json({ error: 'تعذّر قراءة البيانات المرسلة.' }, 400);
  }

  const humanOk = await verifyTurnstile(c.env, String(raw.turnstileToken ?? ''), c.req.raw);
  if (!humanOk) {
    return c.json({ error: 'تعذّر التحقق من الحماية ضد الرسائل الآلية.' }, 400);
  }

  const parsed = validateCreateTenantInput({
    slug: String(raw.slug ?? ''),
    name: String(raw.name ?? ''),
    title: String(raw.title ?? ''),
    gender: raw.gender === 'female' ? 'female' : raw.gender === 'male' ? 'male' : undefined,
    birthDate: raw.birthDate ? String(raw.birthDate) : null,
    deathDate: String(raw.deathDate ?? ''),
    hijriOffset: 0,
    photoTone: raw.photoTone === 'mono' ? 'mono' : 'natural',
    password: String(raw.password ?? ''),
  });
  if (!parsed.ok) return c.json({ error: parsed.error }, 400);

  let decodedPhoto: { mime: string; bytes: Uint8Array } | null = null;
  if (typeof raw.photoDataUrl === 'string' && raw.photoDataUrl.length > 0) {
    decodedPhoto = decodeDataUrlImage(raw.photoDataUrl);
    if (!decodedPhoto) {
      return c.json({ error: 'صيغة أو حجم الصورة غير مسموح به (الحد الأقصى 300 كيلوبايت).' }, 400);
    }
  }

  const sessionSecret = c.env.SESSION_SECRET;
  if (!sessionSecret) {
    return c.json({ error: 'إعدادات الأمان غير مكتملة حالياً.' }, 500);
  }

  const tenantId = randomId(12);
  const photoBlobId = decodedPhoto ? randomId(12) : null;
  const nowIso = new Date().toISOString();
  const { hash, salt } = await hashPassword(parsed.data.password);

  try {
    await c.env.DB.prepare(
      `INSERT INTO tenants (
         id, slug, name, title, gender, birth_date, death_date, hijri_offset,
         photo_blob_id, photo_tone, password_hash, password_salt,
         status, plan_type, dua_total, last_dua_milestone, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'launch-free', 0, 0, ?, ?)`,
    )
      .bind(
        tenantId,
        parsed.data.slug,
        parsed.data.name,
        parsed.data.title,
        parsed.data.gender,
        parsed.data.birthDate,
        parsed.data.deathDate,
        parsed.data.hijriOffset,
        photoBlobId,
        parsed.data.photoTone,
        hash,
        salt,
        nowIso,
        nowIso,
      )
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE/i.test(msg)) {
      return c.json({ error: 'هذا الرابط مستخدم بالفعل — اختر رابطاً آخر.' }, 409);
    }
    return c.json({ error: 'تعذّر حفظ الصفحة حالياً — حاول مرة أخرى.' }, 500);
  }

  if (decodedPhoto && photoBlobId) {
    await c.env.DB.prepare(
      `INSERT INTO media_blobs (id, tenant_id, mime_type, bytes, byte_size, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(photoBlobId, tenantId, decodedPhoto.mime, decodedPhoto.bytes, decodedPhoto.bytes.byteLength, nowIso)
      .run();
  }

  await createNotification(c.env, {
    scope: 'admin',
    tenantId,
    type: 'new_tenant',
    title: 'صفحة جديدة بانتظار التفعيل',
    body: `تم إنشاء صفحة "${parsed.data.name}" (/${parsed.data.slug}).`,
    linkPath: '/admin',
  });

  c.executionCtx.waitUntil(dispatchPushTickle(c.env, 'admin', null));

  const isHttps = new URL(c.req.url).protocol === 'https:';
  const token = await signSessionToken(
    { scope: 'tenant', tenantId, slug: parsed.data.slug, exp: Date.now() + 7 * 24 * 3600 * 1000 },
    sessionSecret,
  );
  c.header('Set-Cookie', buildSessionCookie('sj_tenant_session', token, 7 * 24 * 3600, isHttps));

  const origin = getSiteOrigin(c.env, c.req.raw);
  const whatsappUrl = buildWhatsAppActivationUrl(
    c.env.PUBLIC_SUPPORT_WHATSAPP ?? '',
    parsed.data.name,
    parsed.data.slug,
    origin,
  );

  return c.json(
    {
      ok: true,
      slug: parsed.data.slug,
      status: 'pending',
      dashboardPath: `/${parsed.data.slug}/dashboard`,
      whatsappUrl,
    },
    201,
  );
});
