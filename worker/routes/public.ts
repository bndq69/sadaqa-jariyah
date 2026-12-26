import { Hono } from 'hono';
import type { Env, MemoryRow, TenantRow } from '../types';
import {
  buildMediaUrl,
  bumpDailyMetric,
  checkRateLimit,
  createNotification,
  isLikelyBot,
  toUint8Array,
  verifyTurnstile,
} from '../lib/db';
import { randomId } from '../lib/crypto';
import { isSameOrigin } from '../lib/headers';
import { dispatchPushTickle } from '../lib/webpush';
import { getPublicConfig } from '../lib/seo';
import { validateMemoryInput } from '../../src/shared/validation';
import { shouldNotifyDuaMilestone } from '../../src/shared/milestones';

export const publicRoutes = new Hono<{ Bindings: Env }>();

// Public config (never exposes secrets)
publicRoutes.get('/api/config', async (c) => {
  const cfg = await getPublicConfig(c.env);
  return c.json(cfg);
});

// Serve stored WebP/JPEG/PNG photo blob with nosniff + immutable cache
publicRoutes.get('/media/:id', async (c) => {
  const id = c.req.param('id');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    return c.text('Not found', 404);
  }
  const row = await c.env.DB.prepare(
    `SELECT mb.mime_type, mb.bytes, t.status
     FROM media_blobs mb
     INNER JOIN tenants t ON t.id = mb.tenant_id
     WHERE mb.id = ? AND t.status IN ('active', 'pending')`,
  )
    .bind(id)
    .first<{ mime_type: string; bytes: unknown; status: string }>();

  if (!row || !['image/webp', 'image/jpeg', 'image/png'].includes(row.mime_type)) {
    return c.text('Not found', 404);
  }

  const bytes = toUint8Array(row.bytes);
  if (bytes.byteLength === 0) {
    return c.text('Not found', 404);
  }

  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': row.mime_type,
      'Content-Length': String(bytes.byteLength),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control':
        row.status === 'active' ? 'public, max-age=31536000, immutable' : 'private, max-age=300',
    },
  });
});

// Public memorial data (strictly ZERO PII — only active pages)
publicRoutes.get('/api/p/:slug', async (c) => {
  const slug = c.req.param('slug').trim().toLowerCase();
  const tenant = await c.env.DB.prepare(
    `SELECT id, slug, name, title, gender, birth_date, death_date, hijri_offset, photo_blob_id, photo_tone, dua_total
     FROM tenants
     WHERE slug = ? AND status = 'active'`,
  )
    .bind(slug)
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
        | 'dua_total'
      >
    >();

  if (!tenant) {
    return c.json({ error: 'الصفحة غير موجودة أو غير مفعّلة حالياً.' }, 404);
  }

  const { results: memories } = await c.env.DB.prepare(
    `SELECT id, author_name, relation_tag, body, created_at
     FROM memories
     WHERE tenant_id = ? AND status = 'approved'
     ORDER BY created_at DESC
     LIMIT 100`,
  )
    .bind(tenant.id)
    .all<Pick<MemoryRow, 'id' | 'author_name' | 'relation_tag' | 'body' | 'created_at'>>();

  const cfg = await getPublicConfig(c.env);

  return c.json(
    {
      slug: tenant.slug,
      name: tenant.name,
      title: tenant.title,
      gender: tenant.gender,
      birthDate: tenant.birth_date,
      deathDate: tenant.death_date,
      hijriOffset: tenant.hijri_offset,
      photoUrl: tenant.photo_blob_id ? buildMediaUrl(tenant.photo_blob_id) : null,
      photoTone: tenant.photo_tone,
      audioEnabled: cfg.audioEnabled,
      memories: (memories ?? []).map((m) => ({
        id: m.id,
        authorName: m.author_name,
        relationTag: m.relation_tag,
        body: m.body,
        createdAt: m.created_at,
      })),
    },
    200,
    { 'Cache-Control': 'no-store' },
  );
});

// Aggregated privacy-safe daily visit counter (skips preview bots, stores zero IPs)
publicRoutes.post('/api/p/:slug/visit', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ ok: false }, 403);
  if (isLikelyBot(c.req.header('User-Agent') ?? null)) return c.json({ ok: true });

  const slug = c.req.param('slug').trim().toLowerCase();
  const allowed = await checkRateLimit(c.env, c.req.raw, `visit:${slug}`, 20, 3600);
  if (!allowed) return c.json({ ok: true });

  const tenant = await c.env.DB.prepare(`SELECT id FROM tenants WHERE slug = ? AND status = 'active'`)
    .bind(slug)
    .first<{ id: string }>();
  if (!tenant) return c.json({ ok: false }, 404);

  await bumpDailyMetric(c.env, tenant.id, 'visits');
  return c.json({ ok: true });
});

// Collective dua tap — count revealed ONLY in POST response, batched milestones notify admin & family
publicRoutes.post('/api/p/:slug/dua', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);

  const slug = c.req.param('slug').trim().toLowerCase();
  const allowed = await checkRateLimit(c.env, c.req.raw, `dua:${slug}`, 10, 600);
  if (!allowed) {
    return c.json({ error: 'تقبّل الله دعاءك — يمكنك المحاولة بعد قليل.' }, 429);
  }

  const tenant = await c.env.DB.prepare(
    `UPDATE tenants
     SET dua_total = dua_total + 1, updated_at = ?
     WHERE slug = ? AND status = 'active'
     RETURNING id, name, slug, dua_total, last_dua_milestone`,
  )
    .bind(new Date().toISOString(), slug)
    .first<Pick<TenantRow, 'id' | 'name' | 'slug' | 'dua_total' | 'last_dua_milestone'>>();

  if (!tenant) return c.json({ error: 'الصفحة غير موجودة.' }, 404);

  await bumpDailyMetric(c.env, tenant.id, 'dua_taps');

  const milestone = shouldNotifyDuaMilestone(tenant.dua_total, tenant.last_dua_milestone);
  if (milestone !== null) {
    await c.env.DB.prepare(
      `UPDATE tenants SET last_dua_milestone = ? WHERE id = ? AND last_dua_milestone < ?`,
    )
      .bind(milestone, tenant.id, milestone)
      .run();

    const msgBody = `وصلت الدعوات في صفحة "${tenant.name}" إلى ${milestone} دعوة.`;
    await createNotification(c.env, {
      scope: 'tenant',
      tenantId: tenant.id,
      type: 'dua_milestone',
      title: 'تفاعل دعوات جديد',
      body: msgBody,
      linkPath: `/${tenant.slug}/dashboard`,
    });
    await createNotification(c.env, {
      scope: 'admin',
      tenantId: tenant.id,
      type: 'dua_milestone',
      title: 'محطة دعوات',
      body: msgBody,
      linkPath: '/admin',
    });

    c.executionCtx.waitUntil(
      Promise.allSettled([
        dispatchPushTickle(c.env, 'tenant', tenant.id),
        dispatchPushTickle(c.env, 'admin', null),
      ]),
    );
  }

  return c.json({ ok: true, total: tenant.dua_total });
});

// Submit a memory (saved as pending until family or admin approves)
publicRoutes.post('/api/p/:slug/memories', async (c) => {
  if (!isSameOrigin(c.req.raw)) return c.json({ error: 'طلب غير مسموح.' }, 403);

  const slug = c.req.param('slug').trim().toLowerCase();
  const allowed = await checkRateLimit(c.env, c.req.raw, `mem:${slug}`, 5, 600);
  if (!allowed) {
    return c.json({ error: 'أرسلت عدة مشاركات مؤخراً — حاول بعد دقائق.' }, 429);
  }

  let bodyJson: { authorName?: string; relationTag?: string; body?: string; turnstileToken?: string };
  try {
    bodyJson = await c.req.json();
  } catch {
    return c.json({ error: 'تعذّر قراءة البيانات المرسلة.' }, 400);
  }

  const humanOk = await verifyTurnstile(c.env, bodyJson.turnstileToken, c.req.raw);
  if (!humanOk) {
    return c.json({ error: 'تعذّر التحقق من الحماية ضد الرسائل الآلية.' }, 400);
  }

  const parsed = validateMemoryInput(bodyJson);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  const tenant = await c.env.DB.prepare(
    `SELECT id, slug, name FROM tenants WHERE slug = ? AND status = 'active'`,
  )
    .bind(slug)
    .first<Pick<TenantRow, 'id' | 'slug' | 'name'>>();

  if (!tenant) {
    return c.json({ error: 'الصفحة غير موجودة أو غير مفعّلة.' }, 404);
  }

  const id = randomId(10);
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO memories (id, tenant_id, author_name, relation_tag, body, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
  )
    .bind(id, tenant.id, parsed.data.authorName, parsed.data.relationTag, parsed.data.body, nowIso)
    .run();

  await bumpDailyMetric(c.env, tenant.id, 'submitted_memories');

  await createNotification(c.env, {
    scope: 'tenant',
    tenantId: tenant.id,
    type: 'new_memory',
    title: 'مشاركة جديدة بانتظار المراجعة',
    body: `أرسل "${parsed.data.authorName}" مشاركة في صفحة "${tenant.name}".`,
    linkPath: `/${tenant.slug}/dashboard`,
  });
  await createNotification(c.env, {
    scope: 'admin',
    tenantId: tenant.id,
    type: 'new_memory',
    title: 'مشاركة جديدة معلّقة',
    body: `مشاركة من "${parsed.data.authorName}" في صفحة "${tenant.name}".`,
    linkPath: '/admin',
  });

  c.executionCtx.waitUntil(
    Promise.allSettled([
      dispatchPushTickle(c.env, 'tenant', tenant.id),
      dispatchPushTickle(c.env, 'admin', null),
    ]),
  );

  return c.json({ ok: true, id }, 201);
});
