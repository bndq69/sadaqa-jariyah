import { Hono } from 'hono';
import type { Env, TenantRow } from './types';
import { publicRoutes } from './routes/public';
import { tenantRoutes } from './routes/tenants';
import { dashboardRoutes } from './routes/dashboard';
import { adminRoutes } from './routes/admin';
import { pushRoutes } from './routes/push';
import { applyHeaders, buildSecurityHeaders } from './lib/headers';
import {
  buildLlmsTxt,
  buildPlatformHomeJsonLd,
  buildRobotsTxt,
  buildSitemapXml,
  injectRouteMeta,
  type RouteMeta,
} from './lib/seo';
import { buildMediaUrl, getSiteOrigin } from './lib/db';
import { RESERVED_SLUGS } from '../src/shared/slug';

const app = new Hono<{ Bindings: Env }>();

// Baseline HTTP security headers on all Worker responses
app.use('*', async (c, next) => {
  await next();
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.res = applyHeaders(c.res, buildSecurityHeaders(isHttps));
});

// Mount API & media routes
app.route('/', publicRoutes);
app.route('/', tenantRoutes);
app.route('/', dashboardRoutes);
app.route('/', adminRoutes);
app.route('/', pushRoutes);

// SEO utility endpoints
app.get('/robots.txt', (c) => {
  const origin = getSiteOrigin(c.env, c.req.raw);
  return c.text(buildRobotsTxt(origin), 200, { 'Content-Type': 'text/plain; charset=utf-8' });
});

app.get('/sitemap.xml', (c) => {
  const origin = getSiteOrigin(c.env, c.req.raw);
  return c.text(buildSitemapXml(origin), 200, { 'Content-Type': 'application/xml; charset=utf-8' });
});

app.get('/llms.txt', (c) => {
  const origin = getSiteOrigin(c.env, c.req.raw);
  return c.text(buildLlmsTxt(origin), 200, { 'Content-Type': 'text/plain; charset=utf-8' });
});

// Service Worker (pass through from ASSETS cleanly)
app.get('/sw.js', async (c) => {
  const res = await c.env.ASSETS.fetch(c.req.raw);
  return applyHeaders(res, {
    'Content-Type': 'application/javascript; charset=utf-8',
    'Cache-Control': 'no-cache',
  });
});

async function serveShell(env: Env, request: Request, meta: RouteMeta, status = 200, cacheControl = 'no-store'): Promise<Response> {
  const shellUrl = new URL('/index.html', request.url);
  const baseRes = await env.ASSETS.fetch(new Request(shellUrl.toString()));
  const rewritten = injectRouteMeta(baseRes, meta);
  return new Response(rewritten.body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': cacheControl,
      ...(meta.robots === 'noindex, nofollow' ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
    },
  });
}

// HTML route edge handler (dynamic og:*, robots policy, real HTTP 404)
app.get('*', async (c) => {
  const url = new URL(c.req.url);
  const path = url.pathname !== '/' ? url.pathname.replace(/\/+$/, '') : '/';
  const origin = getSiteOrigin(c.env, c.req.raw);
  const defaultOgImage = `${origin}/og-default.png`;

  // Static indexable platform routes
  if (path === '/') {
    return serveShell(
      c.env,
      c.req.raw,
      {
        title: 'صدقة جارية — أنشئ صفحة ذكرى ودعاء مجانية لفقيدك',
        description:
          'منصة عربية مجانية لعمل صفحة صدقة جارية لذكرى من تحب، مع دعاء متجدد وسجل ذكريات تراجعه الأسرة وإمكانية حفظ نسخة تعمل بدون إنترنت، وبخصوصية كاملة للعائلة.',
        canonical: `${origin}/`,
        robots: 'index, follow',
        ogImage: defaultOgImage,
        ogImageWidth: 1200,
        ogImageHeight: 630,
        jsonLd: buildPlatformHomeJsonLd(origin),
      },
      200,
      'public, max-age=300',
    );
  }

  if (path === '/demo') {
    return serveShell(
      c.env,
      c.req.raw,
      {
        title: 'مثال حي لصفحة ذكرى ودعاء | صدقة جارية',
        description: 'جرّب شكل صفحة صدقة جارية بهوية افتراضية بدون بيانات حقيقية، وشاهد الدعاء المتجدد وسجل الذكريات ولوحة تحكم الأسرة قبل ما تعمل صفحتك.',
        canonical: `${origin}/demo`,
        robots: 'index, follow',
        ogImage: defaultOgImage,
        ogImageWidth: 1200,
        ogImageHeight: 630,
      },
      200,
      'public, max-age=300',
    );
  }

  if (path === '/demo/dashboard') {
    return serveShell(
      c.env,
      c.req.raw,
      {
        title: 'لوحة معاينة تجريبية — صدقة جارية',
        description: 'لوحة معاينة افتراضية لا تحفظ أي بيانات.',
        canonical: `${origin}/demo/dashboard`,
        robots: 'noindex, nofollow',
        ogImage: defaultOgImage,
      },
      200,
      'no-store',
    );
  }

  if (path === '/studio') {
    return serveShell(
      c.env,
      c.req.raw,
      {
        title: 'أنشئ صفحة ذكرى ودعاء مجانية | صدقة جارية',
        description: 'اعمل صفحة صدقة جارية لفقيدك مجاناً وشارك رابطها مع العائلة والأحباء، مع معاينة مباشرة لبياناتك ورابط مخصص وتحميل نسخة محفوظة بدون إنترنت.',
        canonical: `${origin}/studio`,
        robots: 'index, follow',
        ogImage: defaultOgImage,
        ogImageWidth: 1200,
        ogImageHeight: 630,
      },
      200,
      'public, max-age=300',
    );
  }

  // Legacy policy routes redirect permanently to the merged info section on /
  if (path === '/privacy' || path === '/terms') {
    return c.redirect(`${origin}/#info`, 301);
  }

  if (path === '/admin' || path.startsWith('/admin/')) {
    return serveShell(
      c.env,
      c.req.raw,
      {
        title: 'إدارة المنصة — صدقة جارية',
        description: 'لوحة الإدارة الداخلية.',
        canonical: `${origin}/admin`,
        robots: 'noindex, nofollow',
        ogImage: defaultOgImage,
      },
      200,
      'no-store',
    );
  }

  // Family dashboard route: /<slug>/dashboard
  const dashMatch = /^\/([a-z0-9-]+)\/dashboard$/.exec(path);
  if (dashMatch) {
    return serveShell(
      c.env,
      c.req.raw,
      {
        title: 'لوحة الأسرة — صدقة جارية',
        description: 'إدارة صفحة الصدقة الجارية ومراجعة المشاركات وتحميل نسخة بدون إنترنت.',
        canonical: `${origin}${path}`,
        robots: 'noindex, nofollow',
        ogImage: defaultOgImage,
      },
      200,
      'no-store',
    );
  }

  // Dynamic family memorial route: /<slug> (noindex for privacy + dynamic og:* for WhatsApp/Facebook)
  const slugMatch = /^\/([a-z0-9-]+)$/.exec(path);
  if (slugMatch) {
    const slug = slugMatch[1];
    if (!RESERVED_SLUGS.has(slug)) {
      const tenant = await c.env.DB.prepare(
        `SELECT slug, name, title, gender, photo_blob_id FROM tenants WHERE slug = ? AND status = 'active'`,
      )
        .bind(slug)
        .first<Pick<TenantRow, 'slug' | 'name' | 'title' | 'gender' | 'photo_blob_id'>>();

      if (tenant) {
        const verb = tenant.gender === 'female' ? 'لا تنسَهَا من صالح دعائك' : 'لا تنسَهُ من صالح دعائك';
        const ogImage = tenant.photo_blob_id ? `${origin}${buildMediaUrl(tenant.photo_blob_id)}` : defaultOgImage;
        const isDefaultImg = !tenant.photo_blob_id;
        return serveShell(
          c.env,
          c.req.raw,
          {
            title: `صدقة جارية — ${tenant.name}`,
            description: `${tenant.title ? `${tenant.title} · ` : ''}${verb}. إنا لله وإنا إليه راجعون.`,
            canonical: `${origin}/${tenant.slug}`,
            robots: 'noindex, nofollow',
            ogType: 'profile',
            ogImage,
            ...(isDefaultImg ? { ogImageWidth: 1200, ogImageHeight: 630 } : {}),
          },
          200,
          'public, max-age=60',
        );
      }
    }
  }

  // Real HTTP 404 (prevents soft-404)
  return serveShell(
    c.env,
    c.req.raw,
    {
      title: 'الصفحة غير موجودة — صدقة جارية',
      description: 'تعذّر العثور على الصفحة المطلوبة أو لم يتم تفعيلها بعد.',
      robots: 'noindex, nofollow',
      ogImage: defaultOgImage,
    },
    404,
    'no-store',
  );
});

export default app;
