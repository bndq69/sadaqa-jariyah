import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index';
import type { Env } from '../worker/types';

// Minimal HTMLRewriter shim for Node Vitest (real HTMLRewriter runs on Cloudflare Workers)
if (typeof (globalThis as { HTMLRewriter?: unknown }).HTMLRewriter === 'undefined') {
  (globalThis as Record<string, unknown>).HTMLRewriter = class {
    private headAdditions: string[] = [];
    private nextTitle: string | null = null;
    private nextDesc: string | null = null;
    on(selector: string, handler: { element: (el: { setInnerContent: (v: string) => void; setAttribute: (k: string, v: string) => void; append: (v: string) => void }) => void }) {
      handler.element({
        setInnerContent: (v: string) => {
          if (selector === 'title') this.nextTitle = v;
        },
        setAttribute: (k: string, v: string) => {
          if (selector === 'meta[name="description"]' && k === 'content') this.nextDesc = v;
        },
        append: (v: string) => {
          if (selector === 'head') this.headAdditions.push(v);
        },
      });
      return this;
    }
    transform(res: Response): Response {
      const textPromise = res.text().then((html) => {
        let out = html;
        if (this.nextTitle !== null) out = out.replace(/<title>.*?<\/title>/, `<title>${this.nextTitle}</title>`);
        if (this.nextDesc !== null) {
          out = out.replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${this.nextDesc}" />`);
        }
        if (this.headAdditions.length > 0) {
          out = out.replace('</head>', `${this.headAdditions.join('')}\n</head>`);
        }
        return out;
      });
      const stream = new ReadableStream({
        async start(controller) {
          const text = await textPromise;
          controller.enqueue(new TextEncoder().encode(text));
          controller.close();
        },
      });
      return new Response(stream, { status: res.status, headers: res.headers });
    }
  };
}

function createFakeD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(readFileSync('migrations/0001_init.sql', 'utf8'));

  const makeStatement = (sql: string, params: unknown[] = []) => {
    const normalizeParams = (arr: unknown[]) =>
      arr.map((v) => {
        if (v instanceof Uint8Array) return v;
        if (typeof v === 'boolean') return v ? 1 : 0;
        return v ?? null;
      });

    return {
      bind: (...next: unknown[]) => makeStatement(sql, next),
      first: async <T = unknown>() => {
        const stmt = db.prepare(sql);
        const row = stmt.get(...(normalizeParams(params) as never[]));
        return (row ?? null) as T | null;
      },
      all: async <T = unknown>() => {
        const stmt = db.prepare(sql);
        const rows = stmt.all(...(normalizeParams(params) as never[]));
        return { results: rows as T[], success: true, meta: {} };
      },
      run: async () => {
        const stmt = db.prepare(sql);
        const info = stmt.run(...(normalizeParams(params) as never[]));
        return {
          success: true,
          meta: { changes: Number(info.changes ?? 0) },
          results: [],
        };
      },
    };
  };

  return {
    prepare: (sql: string) => makeStatement(sql),
  } as unknown as D1Database;
}

function createEnv(): Env {
  const assets: Fetcher = {
    fetch: async () =>
      new Response(
        '<!doctype html><html lang="ar" dir="rtl"><head><title>base</title><meta name="description" content="base" /></head><body><div id="root"></div></body></html>',
        { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      ),
  } as unknown as Fetcher;

  return {
    DB: createFakeD1(),
    ASSETS: assets,
    SESSION_SECRET: 'super-secret-session-key-at-least-32-chars',
    ADMIN_PASSWORD: 'admin-strong-password',
    PUBLIC_SITE_URL: 'https://sadaqa.example',
    PUBLIC_SUPPORT_WHATSAPP: '201000000000',
    AUDIO_ENABLED: 'false',
  };
}

const dummyCtx = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
} as unknown as ExecutionContext;

function extractCookie(res: Response, name: string): string {
  const setCookie = res.headers.get('Set-Cookie') ?? '';
  const m = new RegExp(`${name}=([^;]+)`).exec(setCookie);
  return m ? `${name}=${m[1]}` : '';
}

describe('worker multi-tenant API, isolation & SEO edges', () => {
  let env: Env;

  beforeEach(() => {
    env = createEnv();
  });

  it('serves clean robots.txt, sitemap.xml (no family slugs or legacy policy pages), and llms.txt', async () => {
    const robots = await worker.fetch(new Request('https://sadaqa.example/robots.txt'), env, dummyCtx);
    expect(robots.status).toBe(200);
    expect(await robots.text()).toContain('Disallow: /admin');

    const sitemap = await worker.fetch(new Request('https://sadaqa.example/sitemap.xml'), env, dummyCtx);
    expect(sitemap.status).toBe(200);
    const smText = await sitemap.text();
    expect(smText).toContain('https://sadaqa.example/studio');
    expect(smText).not.toContain('/admin');
    expect(smText).not.toContain('/privacy');
    expect(smText).not.toContain('/terms');

    const llms = await worker.fetch(new Request('https://sadaqa.example/llms.txt'), env, dummyCtx);
    expect(llms.status).toBe(200);
    expect(llms.headers.get('Content-Type')).toContain('text/plain');
    const llmsText = await llms.text();
    expect(llmsText).not.toContain('/privacy');
    expect(llmsText).not.toContain('/terms');
    expect(llmsText).not.toMatch(/وقور|تتبع|تتبّع|إعلانات/);
  });

  it('redirects legacy /privacy and /terms to /#info and serves clean Home FAQPage JSON-LD', async () => {
    for (const legacy of ['/privacy', '/terms']) {
      const res = await worker.fetch(new Request(`https://sadaqa.example${legacy}`), env, dummyCtx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://sadaqa.example/#info');
    }

    const home = await worker.fetch(new Request('https://sadaqa.example/'), env, dummyCtx);
    expect(home.status).toBe(200);
    const homeHtml = await home.text();
    expect(homeHtml).toContain('"@type":"FAQPage"');
    expect(homeHtml).toContain('بدون إعلانات');
    expect(homeHtml).not.toMatch(/noindex|تتبع|تتبّع|للأبد|وقور/);
  });

  it('enforces pending activation, WhatsApp URL, real 404 before activation, and noindex + og:* after activation', async () => {
    // 1. Create tenant A
    const createRes = await worker.fetch(
      new Request('https://sadaqa.example/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({
          slug: 'abdullah-ali',
          name: 'الحاج عبد الله علي',
          title: 'رحمه الله',
          gender: 'male',
          deathDate: '2024-05-10',
          hijriOffset: 1,
          password: 'family-a-password',
        }),
      }),
      env,
      dummyCtx,
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as { status: string; whatsappUrl: string };
    expect(createJson.status).toBe('pending');
    expect(createJson.whatsappUrl).toContain('https://wa.me/201000000000');

    // 2. While pending: public API & HTML route MUST return real 404 (not soft-404)
    const pubPending = await worker.fetch(new Request('https://sadaqa.example/api/p/abdullah-ali'), env, dummyCtx);
    expect(pubPending.status).toBe(404);
    const htmlPending = await worker.fetch(new Request('https://sadaqa.example/abdullah-ali'), env, dummyCtx);
    expect(htmlPending.status).toBe(404);

    // 3. Admin login + activate
    const adminLogin = await worker.fetch(
      new Request('https://sadaqa.example/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({ password: 'admin-strong-password' }),
      }),
      env,
      dummyCtx,
    );
    expect(adminLogin.status).toBe(200);
    const adminCookie = extractCookie(adminLogin, 'sj_admin_session');

    const overviewRes = await worker.fetch(
      new Request('https://sadaqa.example/api/admin/overview', {
        headers: { Cookie: adminCookie },
      }),
      env,
      dummyCtx,
    );
    const overview = (await overviewRes.json()) as { tenants: Array<{ id: string }>; kpis: { pending: number } };
    expect(overview.kpis.pending).toBe(1);
    const tenantId = overview.tenants[0].id;

    const actRes = await worker.fetch(
      new Request(`https://sadaqa.example/api/admin/tenants/${tenantId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://sadaqa.example',
          Cookie: adminCookie,
        },
        body: JSON.stringify({ status: 'active' }),
      }),
      env,
      dummyCtx,
    );
    expect(actRes.status).toBe(200);

    // 4. Now public API returns 200 with zero PII (no password_hash/salt)
    const pubActive = await worker.fetch(new Request('https://sadaqa.example/api/p/abdullah-ali'), env, dummyCtx);
    expect(pubActive.status).toBe(200);
    const pubText = await pubActive.text();
    expect(pubText).not.toContain('password_hash');
    expect(pubText).not.toContain('password_salt');
    expect((JSON.parse(pubText) as { hijriOffset: number }).hijriOffset).toBe(0);

    // 5. HTML route keeps noindex, nofollow for privacy (header verified)
    const htmlActive = await worker.fetch(new Request('https://sadaqa.example/abdullah-ali'), env, dummyCtx);
    expect(htmlActive.status).toBe(200);
    expect(htmlActive.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('strictly isolates tenant A from accessing tenant B dashboard or memories', async () => {
    const resA = await worker.fetch(
      new Request('https://sadaqa.example/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({
          slug: 'tenant-one',
          name: 'الأول',
          gender: 'male',
          deathDate: '2024-01-01',
          password: 'password-one-123',
        }),
      }),
      env,
      dummyCtx,
    );
    const cookieA = extractCookie(resA, 'sj_tenant_session');

    await worker.fetch(
      new Request('https://sadaqa.example/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({
          slug: 'tenant-two',
          name: 'الثانية',
          gender: 'female',
          deathDate: '2024-02-02',
          password: 'password-two-456',
        }),
      }),
      env,
      dummyCtx,
    );

    // Tenant A tries to access Tenant B dashboard -> MUST be 401
    const crossRead = await worker.fetch(
      new Request('https://sadaqa.example/api/tenant/tenant-two/me', {
        headers: { Cookie: cookieA },
      }),
      env,
      dummyCtx,
    );
    expect(crossRead.status).toBe(401);

    // Unauthenticated admin overview -> MUST be 401
    const unauthAdmin = await worker.fetch(new Request('https://sadaqa.example/api/admin/overview'), env, dummyCtx);
    expect(unauthAdmin.status).toBe(401);
  });

  it('rejects reserved slugs and duplicate slugs', async () => {
    const reserved = await worker.fetch(
      new Request('https://sadaqa.example/api/slug-check?slug=admin'),
      env,
      dummyCtx,
    );
    expect(((await reserved.json()) as { available: boolean }).available).toBe(false);

    const first = await worker.fetch(
      new Request('https://sadaqa.example/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({
          slug: 'unique-person',
          name: 'أحمد',
          gender: 'male',
          deathDate: '2024-03-01',
          password: 'password-1234',
        }),
      }),
      env,
      dummyCtx,
    );
    expect(first.status).toBe(201);

    const dup = await worker.fetch(
      new Request('https://sadaqa.example/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({
          slug: 'unique-person',
          name: 'آخر',
          gender: 'male',
          deathDate: '2024-03-01',
          password: 'password-5678',
        }),
      }),
      env,
      dummyCtx,
    );
    expect(dup.status).toBe(409);
  });

  it('enforces P6 hardening: oversized photoDataUrl cap, 404 canonical omission, robots /demo/dashboard, push host allowlist, admin missing-id 404 & recentMemories', async () => {
    const robots = await worker.fetch(new Request('https://sadaqa.example/robots.txt'), env, dummyCtx);
    expect(await robots.text()).toContain('Disallow: /demo/dashboard');

    const missing = await worker.fetch(new Request('https://sadaqa.example/no-such-page-xyz'), env, dummyCtx);
    expect(missing.status).toBe(404);
    const missingHtml = await missing.text();
    expect(missingHtml).not.toContain('rel="canonical"');
    expect(missingHtml).not.toContain('property="og:url"');

    // Oversized base64 rejected immediately before atob()
    const oversized = `data:image/webp;base64,${'A'.repeat(425_000)}`;
    const badPhoto = await worker.fetch(
      new Request('https://sadaqa.example/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({
          slug: 'big-photo-test',
          name: 'تجربة',
          gender: 'male',
          deathDate: '2024-01-01',
          password: 'password-1234',
          photoDataUrl: oversized,
        }),
      }),
      env,
      dummyCtx,
    );
    expect(badPhoto.status).toBe(400);

    // Admin login
    const adminLogin = await worker.fetch(
      new Request('https://sadaqa.example/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({ password: 'admin-strong-password' }),
      }),
      env,
      dummyCtx,
    );
    const adminCookie = extractCookie(adminLogin, 'sj_admin_session');

    // Missing tenant edit/delete return 404 (not silent 200)
    const missingPatch = await worker.fetch(
      new Request('https://sadaqa.example/api/admin/tenants/nonexistent-id', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example', Cookie: adminCookie },
        body: JSON.stringify({ name: 'تحديث', title: '', gender: 'male', deathDate: '2024-01-01', photoTone: 'natural' }),
      }),
      env,
      dummyCtx,
    );
    expect(missingPatch.status).toBe(404);

    const missingDel = await worker.fetch(
      new Request('https://sadaqa.example/api/admin/tenants/nonexistent-id', {
        method: 'DELETE',
        headers: { Origin: 'https://sadaqa.example', Cookie: adminCookie },
      }),
      env,
      dummyCtx,
    );
    expect(missingDel.status).toBe(404);

    // Untrusted push endpoint rejected
    const badPush = await worker.fetch(
      new Request('https://sadaqa.example/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example', Cookie: adminCookie },
        body: JSON.stringify({
          scope: 'admin',
          subscription: { endpoint: 'https://evil.example/hook', keys: { p256dh: 'abc', auth: 'def' } },
        }),
      }),
      env,
      dummyCtx,
    );
    expect(badPush.status).toBe(400);

    // Overview returns recentMemories array
    const ov = await worker.fetch(
      new Request('https://sadaqa.example/api/admin/overview', { headers: { Cookie: adminCookie } }),
      env,
      dummyCtx,
    );
    expect(ov.status).toBe(200);
    const ovJson = (await ov.json()) as { recentMemories: unknown[] };
    expect(Array.isArray(ovJson.recentMemories)).toBe(true);
  });

  it('serves D1 BLOB number[] arrays as binary bytes with Content-Length, rejects empty blobs, versions photoUrl, and omits fixed og:image dims on custom photos', async () => {
    const sampleWebp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x0c, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58,
    ]);
    const photoDataUrl = `data:image/webp;base64,${btoa(String.fromCharCode(...sampleWebp))}`;

    // Create active tenant with photo
    const createRes = await worker.fetch(
      new Request('https://sadaqa.example/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({
          slug: 'photo-blob-test',
          name: 'اختبار الصورة',
          gender: 'male',
          deathDate: '2025-12-26',
          password: 'password-1234',
          photoDataUrl,
        }),
      }),
      env,
      dummyCtx,
    );
    expect(createRes.status).toBe(201);

    // Admin activates tenant
    const adminLogin = await worker.fetch(
      new Request('https://sadaqa.example/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example' },
        body: JSON.stringify({ password: 'admin-strong-password' }),
      }),
      env,
      dummyCtx,
    );
    const adminCookie = extractCookie(adminLogin, 'sj_admin_session');
    const ov = (await (
      await worker.fetch(new Request('https://sadaqa.example/api/admin/overview', { headers: { Cookie: adminCookie } }), env, dummyCtx)
    ).json()) as { tenants: Array<{ id: string; photo_blob_id: string }> };
    const tenantId = ov.tenants[0].id;
    const blobId = ov.tenants[0].photo_blob_id;
    await worker.fetch(
      new Request(`https://sadaqa.example/api/admin/tenants/${tenantId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Origin: 'https://sadaqa.example', Cookie: adminCookie },
        body: JSON.stringify({ status: 'active' }),
      }),
      env,
      dummyCtx,
    );

    // Wrap D1 so media_blobs.bytes is returned as plain JS number[] just like production Cloudflare D1
    const origPrepare = env.DB.prepare.bind(env.DB);
    env.DB.prepare = ((sql: string) => {
      const stmt = origPrepare(sql);
      if (sql.includes('FROM media_blobs')) {
        const wrap = (s: D1PreparedStatement): D1PreparedStatement => ({
          ...s,
          bind: (...args: unknown[]) => wrap(s.bind(...args)),
          first: async <T = unknown>() => {
            const row = await s.first<Record<string, unknown>>();
            if (row && row.bytes instanceof Uint8Array) {
              return { ...row, bytes: Array.from(row.bytes) } as T;
            }
            return row as T | null;
          },
        });
        return wrap(stmt);
      }
      return stmt;
    }) as D1Database['prepare'];

    // GET /media/:id returns exact binary bytes + Content-Length
    const mediaRes = await worker.fetch(new Request(`https://sadaqa.example/media/${blobId}?v=2`), env, dummyCtx);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get('Content-Type')).toBe('image/webp');
    expect(mediaRes.headers.get('Content-Length')).toBe(String(sampleWebp.byteLength));
    const gotBytes = new Uint8Array(await mediaRes.arrayBuffer());
    expect(Array.from(gotBytes)).toEqual(Array.from(sampleWebp));

    // Public API appends cache-busting query string
    const pubJson = (await (
      await worker.fetch(new Request('https://sadaqa.example/api/p/photo-blob-test'), env, dummyCtx)
    ).json()) as { photoUrl: string };
    expect(pubJson.photoUrl).toBe(`/media/${blobId}?v=2`);

    // HTML og:image uses ?v=2 and omits hardcoded 1200x630 dimensions
    const htmlRes = await worker.fetch(new Request('https://sadaqa.example/photo-blob-test'), env, dummyCtx);
    const htmlText = await htmlRes.text();
    expect(htmlText).toContain(`property="og:image" content="https://sadaqa.example/media/${blobId}?v=2"`);
    expect(htmlText).not.toContain('property="og:image:width"');
    expect(htmlText).not.toContain('property="og:image:height"');

    // Empty 0-byte blob must return 404 (never cached as 200 immutable)
    env.DB.prepare = ((sql: string) => {
      const stmt = origPrepare(sql);
      if (sql.includes('FROM media_blobs')) {
        const wrap = (s: D1PreparedStatement): D1PreparedStatement => ({
          ...s,
          bind: (...args: unknown[]) => wrap(s.bind(...args)),
          first: async <T = unknown>() => {
            const row = await s.first<Record<string, unknown>>();
            return row ? ({ ...row, bytes: [] } as T) : null;
          },
        });
        return wrap(stmt);
      }
      return stmt;
    }) as D1Database['prepare'];
    const emptyRes = await worker.fetch(new Request(`https://sadaqa.example/media/${blobId}`), env, dummyCtx);
    expect(emptyRes.status).toBe(404);
  });
});
