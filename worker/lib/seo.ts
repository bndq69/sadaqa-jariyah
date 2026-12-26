import type { Env } from '../types';

export interface RouteMeta {
  title: string;
  description: string;
  canonical?: string;
  robots: 'index, follow' | 'noindex, nofollow';
  ogType?: 'website' | 'profile' | 'article';
  ogImage: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  jsonLd?: Record<string, unknown>[];
}

export function buildPlatformHomeJsonLd(origin: string): Record<string, unknown>[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'صدقة جارية',
      url: `${origin}/`,
      logo: `${origin}/favicon.svg`,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'صدقة جارية',
      url: `${origin}/`,
      inLanguage: 'ar',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'هل إنشاء الصفحة مجاني؟',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'أيوه، المنصة مجانية حالياً بالكامل وبدون إعلانات أو رسوم خفية.',
          },
        },
        {
          '@type': 'Question',
          name: 'هل بتظهر صفحة الفقيد في بحث جوجل؟',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'لأ، مش بتظهر في نتائج البحث؛ بتظهر معاينتها بس لما تشارك الرابط على واتساب أو فيسبوك.',
          },
        },
        {
          '@type': 'Question',
          name: 'إزاي بتتفعّل الصفحة بعد ما أعملها؟',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'بنحفظها الأول قيد التفعيل حمايةً من الصفحات الوهمية، وبعد ما تخلّص راسلنا على واتساب وهنفعّلهالك.',
          },
        },
        {
          '@type': 'Question',
          name: 'طب لو الموقع أو الدومين وقف؟',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'مش بنوعد إن الاستضافة تفضل شغالة على طول، وعشان كده تقدر تحمّل نسخة كاملة على جهازك وتفتحها بدون إنترنت.',
          },
        },
      ],
    },
  ];
}

export function injectRouteMeta(htmlResponse: Response, meta: RouteMeta): Response {
  const rewriter = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(meta.title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', meta.description);
      },
    })
    .on('head', {
      element(el) {
        el.append(
          `\n<meta name="robots" content="${meta.robots}" />` +
            (meta.canonical ? `\n<link rel="canonical" href="${escapeAttr(meta.canonical)}" />` : '') +
            `\n<meta property="og:site_name" content="صدقة جارية" />` +
            `\n<meta property="og:locale" content="ar_EG" />` +
            `\n<meta property="og:type" content="${meta.ogType ?? 'website'}" />` +
            `\n<meta property="og:title" content="${escapeAttr(meta.title)}" />` +
            `\n<meta property="og:description" content="${escapeAttr(meta.description)}" />` +
            (meta.canonical ? `\n<meta property="og:url" content="${escapeAttr(meta.canonical)}" />` : '') +
            `\n<meta property="og:image" content="${escapeAttr(meta.ogImage)}" />` +
            (meta.ogImageWidth && meta.ogImageHeight
              ? `\n<meta property="og:image:width" content="${meta.ogImageWidth}" />` +
                `\n<meta property="og:image:height" content="${meta.ogImageHeight}" />`
              : '') +
            `\n<meta name="twitter:card" content="summary_large_image" />` +
            `\n<meta name="twitter:title" content="${escapeAttr(meta.title)}" />` +
            `\n<meta name="twitter:description" content="${escapeAttr(meta.description)}" />` +
            `\n<meta name="twitter:image" content="${escapeAttr(meta.ogImage)}" />` +
            (meta.jsonLd && meta.jsonLd.length > 0
              ? `\n<script type="application/ld+json">${safeJsonLd(meta.jsonLd)}</script>`
              : ''),
          { html: true },
        );
      },
    });

  return rewriter.transform(htmlResponse);
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildRobotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /admin',
    'Disallow: /demo/dashboard',
    'Disallow: /*/dashboard',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml(origin: string): string {
  // ONLY public indexable platform routes (ZERO family /<slug>, ZERO /admin, ZERO /*/dashboard)
  const paths = ['/', '/demo', '/studio'];
  const entries = paths
    .map((p) => `  <url><loc>${escapeAttr(`${origin}${p}`)}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildLlmsTxt(origin: string): string {
  return `# صدقة جارية

> منصة عربية مجانية لإنشاء صفحات ذكرى ودعاء لفقيدك، بخصوصية للعائلات وإمكانية حفظ نسخة تعمل بدون إنترنت.

## Key Public Pages
- [الرئيسية](${origin}/): تعريف بالمنصة وكيف تعمل والأسئلة الشائعة والخصوصية والضوابط.
- [مثال تفاعلي](${origin}/demo): معاينة لهوية افتراضية بدون بيانات حقيقية.
- [إنشاء صفحة](${origin}/studio): نموذج إنشاء صفحة صدقة جارية جديدة.
`;
}

export async function getPublicConfig(env: Env): Promise<{ audioEnabled: boolean; supportWhatsApp: string; turnstileEnabled: boolean }> {
  return {
    audioEnabled: env.AUDIO_ENABLED === 'true',
    supportWhatsApp: (env.PUBLIC_SUPPORT_WHATSAPP ?? '').trim(),
    turnstileEnabled: Boolean(env.TURNSTILE_SECRET_KEY),
  };
}
