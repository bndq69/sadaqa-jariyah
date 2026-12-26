export const RESERVED_SLUGS = new Set([
  'api',
  'admin',
  'studio',
  'demo',
  'login',
  'signup',
  'dashboard',
  'reception',
  'assets',
  'media',
  'audio',
  'privacy',
  'terms',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'sw.js',
  'favicon.ico',
  'favicon.svg',
  'og-default.png',
  'health',
  'p',
  'k',
  'about',
  'help',
  'support',
  'contact',
  'static',
  'cdn-cgi',
]);

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/;

export function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export type SlugValidationResult =
  | { ok: true; slug: string }
  | { ok: false; error: string };

export function validateSlug(raw: string): SlugValidationResult {
  const slug = normalizeSlug(raw);
  if (!slug) {
    return { ok: false, error: 'اكتب رابطاً مختصراً للصفحة بالحروف الإنجليزية.' };
  }
  if (slug.length < 3 || slug.length > 48) {
    return { ok: false, error: 'طول الرابط يكون بين 3 و48 حرفاً.' };
  }
  if (!SLUG_PATTERN.test(slug)) {
    return {
      ok: false,
      error: 'استخدم حروفاً إنجليزية صغيرة وأرقاماً وشرطة (-) فقط، بدون شرطة في البداية أو النهاية.',
    };
  }
  if (RESERVED_SLUGS.has(slug)) {
    return { ok: false, error: 'هذا الرابط محجوز للمنصة — اختر رابطاً آخر.' };
  }
  return { ok: true, slug };
}
