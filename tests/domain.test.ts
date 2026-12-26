import { describe, expect, it } from 'vitest';
import { normalizeSlug, validateSlug, RESERVED_SLUGS } from '../src/shared/slug';
import {
  getAnniversaryLabel,
  getFullYearsElapsed,
  formatGregorianArabic,
  formatHijriArabic,
  formatMonthYearArabic,
} from '../src/shared/dates';
import { getVerifiedDuas, getGenderCopy, getRelationOptions } from '../src/shared/duas';
import {
  validateCreateTenantInput,
  validateUpdateTenantInput,
  validateMemoryInput,
  isValidWebPDataSize,
} from '../src/shared/validation';
import { buildKeepsakeHtml } from '../src/shared/keepsake';
import { shouldNotifyDuaMilestone } from '../src/shared/milestones';
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  constantTimeEqual,
} from '../worker/lib/crypto';

describe('slug rules', () => {
  it('normalizes spaces and uppercase safely', () => {
    expect(normalizeSlug('  Ahmed-Hassan  ')).toBe('ahmed-hassan');
  });

  it('accepts clean lowercase slug', () => {
    expect(validateSlug('abdullah-mahmoud-2025').ok).toBe(true);
  });

  it('rejects too short, leading/trailing hyphen, and invalid characters', () => {
    expect(validateSlug('ab').ok).toBe(false);
    expect(validateSlug('-ahmed').ok).toBe(false);
    expect(validateSlug('ahmed-').ok).toBe(false);
    expect(validateSlug('ahmed_ali').ok).toBe(false);
    expect(validateSlug('أحمد').ok).toBe(false);
    expect(validateSlug('a'.repeat(49)).ok).toBe(false);
  });

  it('blocks every reserved platform slug', () => {
    for (const word of ['api', 'admin', 'studio', 'demo', 'dashboard', 'privacy', 'terms', 'sw.js', 'robots.txt']) {
      expect(RESERVED_SLUGS.has(word)).toBe(true);
      expect(validateSlug(word).ok).toBe(false);
    }
  });
});

describe('Gregorian anniversary & Hijri dates', () => {
  it('does NOT report 1st anniversary before 12 full months elapse (regression fix)', () => {
    expect(getFullYearsElapsed('2025-12-26', new Date(2026, 0, 10))).toBe(0);
    expect(getAnniversaryLabel('2025-12-26', new Date(2026, 0, 10), 'male')).toBe('');
    expect(getFullYearsElapsed('2025-12-26', new Date(2026, 11, 25))).toBe(0);
  });

  it('reports 1st, 2nd, and 15th anniversaries accurately for male and female', () => {
    expect(getAnniversaryLabel('2025-12-26', new Date(2026, 11, 26), 'male')).toBe('الذكرى السنوية الأولى لرحيله');
    expect(getAnniversaryLabel('2024-12-26', new Date(2026, 11, 26), 'female')).toBe('الذكرى السنوية الثانية لرحيلها');
    expect(getAnniversaryLabel('2011-05-10', new Date(2026, 5, 10), 'male')).toBe('الذكرى السنوية الـ 15 لرحيله');
  });

  it('formats Gregorian, Hijri (with ±1 offset), and static Month/Year dates', () => {
    expect(formatGregorianArabic('2025-12-26')).toContain('2025');
    expect(formatHijriArabic('2025-12-26', 0)).toContain('هـ');
    const base = formatHijriArabic('2025-12-26', 0);
    const shifted = formatHijriArabic('2025-12-26', 1);
    expect(base).not.toBe(shifted);
    expect(formatMonthYearArabic('2026-01-15T10:00:00Z')).toContain('2026');
  });
});

describe('verified duas & gender adaptation', () => {
  it('adapts pronouns and replaces literal فلان بن فلان with actual name', () => {
    const maleDuas = getVerifiedDuas('male', 'عبد الرحمن محمود');
    const femaleDuas = getVerifiedDuas('female', 'فاطمة حسن');
    expect(maleDuas.length).toBe(10);
    expect(femaleDuas.length).toBe(10);
    expect(maleDuas.some((d) => d.text.includes('فُلَانَ'))).toBe(false);
    expect(femaleDuas.some((d) => d.text.includes('فُلَانَ'))).toBe(false);
    expect(maleDuas[3].text).toContain('عبد الرحمن محمود');
    expect(femaleDuas[3].text).toContain('فاطمة حسن');
    expect(femaleDuas[0].text).toContain('ارْحَمْهَا');
    expect(maleDuas[0].text).toContain('ارْحَمْهُ');
  });

  it('returns clean gendered UI labels and relation chips', () => {
    expect(getGenderCopy('male').duaHeading).toContain('تنسَهُ');
    expect(getGenderCopy('female').duaHeading).toContain('تنسَهَا');
    expect(getRelationOptions('female')).toContain('صديقتها');
    expect(getRelationOptions('male')).toContain('صديقه');
  });
});

describe('input validation & media limits', () => {
  it('accepts valid tenant creation input, forces hijriOffset to 0, and defaults empty title', () => {
    const res = validateCreateTenantInput({
      slug: 'abdullah-hassan',
      name: 'الحاج عبد الله حسن',
      title: '',
      gender: 'male',
      birthDate: '1950-03-14',
      deathDate: '2024-08-20',
      hijriOffset: 1,
      photoTone: 'natural',
      password: 'strong-password-123',
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.hijriOffset).toBe(0);

    const upd = validateUpdateTenantInput({
      name: 'الحاج عبد الله حسن',
      title: '',
      gender: 'male',
      birthDate: '1950-03-14',
      deathDate: '2024-08-20',
      hijriOffset: -1,
      photoTone: 'natural',
    });
    expect(upd.ok).toBe(true);
    if (upd.ok) expect(upd.data.hijriOffset).toBe(0);
  });

  it('rejects death date before birth date and weak password', () => {
    const res = validateCreateTenantInput({
      slug: 'bad-dates',
      name: 'اسم تجريبي',
      title: '',
      gender: 'male',
      birthDate: '2025-01-01',
      deathDate: '2020-01-01',
      hijriOffset: 0,
      photoTone: 'natural',
      password: '123',
    });
    expect(res.ok).toBe(false);
  });

  it('defaults empty memory author to فاعل خير and blocks >500 chars', () => {
    const okRes = validateMemoryInput({
      authorName: '   ',
      relationTag: 'صديقه',
      body: 'اللهم اغفر له وارحمه.',
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) expect(okRes.data.authorName).toBe('فاعل خير');

    const badRes = validateMemoryInput({
      authorName: 'أحمد',
      relationTag: '',
      body: 'أ'.repeat(501),
    });
    expect(badRes.ok).toBe(false);
  });

  it('enforces photo byte limit', () => {
    expect(isValidWebPDataSize('image/webp', 120_000)).toBe(true);
    expect(isValidWebPDataSize('image/webp', 350_000)).toBe(false);
    expect(isValidWebPDataSize('image/svg+xml', 1000)).toBe(false);
  });
});

describe('offline keepsake HTML export', () => {
  it('generates self-contained HTML with zero external URLs and escapes user text', () => {
    const html = buildKeepsakeHtml({
      name: 'أ. عبد الله <script>alert(1)</script>',
      title: 'مثال محفوظ',
      gender: 'male',
      birthDate: '1950-03-14',
      deathDate: '2024-08-20',
      hijriOffset: 0,
      photoTone: 'mono',
      photoDataUrl: null,
      duaTotal: 14,
      memories: [
        {
          authorName: 'طارق',
          relationTag: 'جاره',
          body: 'ربنا يرحمه <b>آمين</b>',
          createdAt: '2025-05-01T12:00:00Z',
        },
      ],
      exportedAtIso: '2026-12-25T12:00:00Z',
    });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('https://fonts.googleapis.com');
    expect(html).not.toContain('http://');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('صحيح مسلم (1631)');
  });
});

describe('dua milestone batching', () => {
  it('fires on 10, 25, 50, 100, 200 without spamming every tap', () => {
    expect(shouldNotifyDuaMilestone(1, 0)).toBeNull();
    expect(shouldNotifyDuaMilestone(9, 0)).toBeNull();
    expect(shouldNotifyDuaMilestone(10, 0)).toBe(10);
    expect(shouldNotifyDuaMilestone(11, 10)).toBeNull();
    expect(shouldNotifyDuaMilestone(25, 10)).toBe(25);
    expect(shouldNotifyDuaMilestone(50, 25)).toBe(50);
    expect(shouldNotifyDuaMilestone(100, 50)).toBe(100);
    expect(shouldNotifyDuaMilestone(200, 100)).toBe(200);
  });
});

describe('worker crypto helpers', () => {
  it('hashes and verifies passwords with per-user salt (PBKDF2-SHA256)', async () => {
    const a = await hashPassword('sadaqa-secret-1');
    const b = await hashPassword('sadaqa-secret-1');
    expect(a.salt).not.toBe(b.salt);
    expect(await verifyPassword('sadaqa-secret-1', a.hash, a.salt)).toBe(true);
    expect(await verifyPassword('wrong-password', a.hash, a.salt)).toBe(false);
  });

  it('signs and verifies HMAC session tokens and rejects tampering/expiry', async () => {
    const secret = 'test-secret-with-at-least-32-characters-1234';
    const token = await signSessionToken(
      { scope: 'tenant', tenantId: 't-123', slug: 'abdullah', exp: Date.now() + 60_000 },
      secret,
    );
    const verified = await verifySessionToken(token, secret);
    expect(verified?.scope).toBe('tenant');
    expect(verified?.tenantId).toBe('t-123');

    const tampered = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
    expect(await verifySessionToken(tampered, secret)).toBeNull();

    const expired = await signSessionToken(
      { scope: 'admin', exp: Date.now() - 1000 },
      secret,
    );
    expect(await verifySessionToken(expired, secret)).toBeNull();
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
  });
});
