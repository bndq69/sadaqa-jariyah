export type Gender = 'male' | 'female';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const ARABIC_ORDINALS = [
  '',
  'الأولى',
  'الثانية',
  'الثالثة',
  'الرابعة',
  'الخامسة',
  'السادسة',
  'السابعة',
  'الثامنة',
  'التاسعة',
  'العاشرة',
];

export function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } | null {
  const m = ISO_DATE_RE.exec(isoDate.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/**
 * Computes FULL Gregorian years elapsed (never naive year subtraction).
 * Example: death 2025-12-26 vs ref 2026-01-10 => 0 full years.
 */
export function getFullYearsElapsed(deathIsoDate: string, refDate: Date = new Date()): number {
  const parts = parseIsoDateParts(deathIsoDate);
  if (!parts) return 0;
  const refY = refDate.getFullYear();
  const refM = refDate.getMonth() + 1;
  const refD = refDate.getDate();

  let years = refY - parts.year;
  if (refM < parts.month || (refM === parts.month && refD < parts.day)) {
    years -= 1;
  }
  return Math.max(0, years);
}

/**
 * Quiet anniversary label shown ONLY after at least 1 full Gregorian year passes.
 * Before year 1, returns empty string (no painful day/month countdown).
 */
export function getAnniversaryLabel(
  deathIsoDate: string,
  refDate: Date = new Date(),
  gender: Gender = 'male',
): string {
  const years = getFullYearsElapsed(deathIsoDate, refDate);
  if (years < 1) return '';
  const suffix = gender === 'female' ? 'لرحيلها' : 'لرحيله';
  if (years <= 10) {
    return `الذكرى السنوية ${ARABIC_ORDINALS[years]} ${suffix}`;
  }
  return `الذكرى السنوية الـ ${years} ${suffix}`;
}

export function formatGregorianArabic(isoDate: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return '';
  return `${parts.day} ${ARABIC_MONTHS[parts.month - 1]} ${parts.year}`;
}

export function formatHijriArabic(isoDate: string, dayOffset = 0): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return '';
  const clampedOffset = Math.max(-2, Math.min(2, Math.round(dayOffset)));
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + clampedOffset, 12, 0, 0));
  try {
    const formatted = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
    return formatted.endsWith('هـ') ? formatted : `${formatted} هـ`;
  } catch {
    return '';
  }
}

/** Static month + year only (never relative "X months ago"). */
export function formatMonthYearArabic(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return '';
  return `${ARABIC_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function todayIsoDay(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
