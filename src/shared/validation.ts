import { parseIsoDateParts, type Gender } from './dates';
import { validateSlug } from './slug';

export type PhotoTone = 'natural' | 'mono';
export type TenantStatus = 'pending' | 'active' | 'expired' | 'suspended' | 'deleted';

export const MAX_PHOTO_BYTES = 300_000;
export const TARGET_PHOTO_BYTES = 150_000;
export const ALLOWED_PHOTO_MIMES = new Set(['image/webp', 'image/jpeg', 'image/png']);

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface CreateTenantPayload {
  slug: string;
  name: string;
  title?: string;
  gender: Gender;
  birthDate?: string | null;
  deathDate: string;
  hijriOffset?: number;
  photoTone?: PhotoTone;
  password: string;
}

export interface CleanCreateTenantData {
  slug: string;
  name: string;
  title: string;
  gender: Gender;
  birthDate: string | null;
  deathDate: string;
  hijriOffset: number;
  photoTone: PhotoTone;
  password: string;
}

export function validateCreateTenantInput(raw: Partial<CreateTenantPayload>): ValidationResult<CleanCreateTenantData> {
  const slugRes = validateSlug(String(raw.slug ?? ''));
  if (!slugRes.ok) return slugRes;

  const name = String(raw.name ?? '').trim();
  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: 'اكتب اسم الفقيد أو الفقيدة (بين حرفين و80 حرفاً).' };
  }

  const title = String(raw.title ?? '').trim().slice(0, 100);
  const gender: Gender = raw.gender === 'female' ? 'female' : raw.gender === 'male' ? 'male' : ('' as Gender);
  if (gender !== 'male' && gender !== 'female') {
    return { ok: false, error: 'اختر النوع (ذكر أو أنثى) لضبط صياغة الأدعية.' };
  }

  const deathDate = String(raw.deathDate ?? '').trim();
  const deathParts = parseIsoDateParts(deathDate);
  if (!deathParts) {
    return { ok: false, error: 'أدخل تاريخ الوفاة بشكل صحيح.' };
  }

  let birthDate: string | null = null;
  const rawBirth = String(raw.birthDate ?? '').trim();
  if (rawBirth) {
    const birthParts = parseIsoDateParts(rawBirth);
    if (!birthParts) {
      return { ok: false, error: 'أدخل تاريخ الميلاد بشكل صحيح أو اتركه فارغاً.' };
    }
    if (rawBirth > deathDate) {
      return { ok: false, error: 'تاريخ الميلاد لا يمكن أن يكون بعد تاريخ الوفاة.' };
    }
    birthDate = rawBirth;
  }

  // Hijri date is always automatic (Umm al-Qura); manual override removed by product decision.
  const hijriOffset = 0;

  const photoTone: PhotoTone = raw.photoTone === 'mono' ? 'mono' : 'natural';

  const password = String(raw.password ?? '');
  if (password.length < 6 || password.length > 128) {
    return { ok: false, error: 'كلمة سر لوحة الأسرة يجب أن تكون 6 أحرف على الأقل.' };
  }

  return {
    ok: true,
    data: {
      slug: slugRes.slug,
      name,
      title,
      gender,
      birthDate,
      deathDate,
      hijriOffset,
      photoTone,
      password,
    },
  };
}

export interface UpdateTenantPayload {
  name?: string;
  title?: string;
  gender?: Gender;
  birthDate?: string | null;
  deathDate?: string;
  hijriOffset?: number;
  photoTone?: PhotoTone;
}

export function validateUpdateTenantInput(raw: UpdateTenantPayload): ValidationResult<{
  name: string;
  title: string;
  gender: Gender;
  birthDate: string | null;
  deathDate: string;
  hijriOffset: number;
  photoTone: PhotoTone;
}> {
  const name = String(raw.name ?? '').trim();
  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: 'اكتب اسم الفقيد أو الفقيدة (بين حرفين و80 حرفاً).' };
  }
  const title = String(raw.title ?? '').trim().slice(0, 100);
  if (raw.gender !== 'male' && raw.gender !== 'female') {
    return { ok: false, error: 'اختر النوع (ذكر أو أنثى).' };
  }
  const deathDate = String(raw.deathDate ?? '').trim();
  if (!parseIsoDateParts(deathDate)) {
    return { ok: false, error: 'تاريخ الوفاة غير صالح.' };
  }
  let birthDate: string | null = null;
  const rawBirth = String(raw.birthDate ?? '').trim();
  if (rawBirth) {
    if (!parseIsoDateParts(rawBirth)) {
      return { ok: false, error: 'تاريخ الميلاد غير صالح.' };
    }
    if (rawBirth > deathDate) {
      return { ok: false, error: 'تاريخ الميلاد لا يمكن أن يكون بعد تاريخ الوفاة.' };
    }
    birthDate = rawBirth;
  }
  // Hijri date is always automatic (Umm al-Qura); manual override removed by product decision.
  const hijriOffset = 0;
  const photoTone: PhotoTone = raw.photoTone === 'mono' ? 'mono' : 'natural';

  return {
    ok: true,
    data: { name, title, gender: raw.gender, birthDate, deathDate, hijriOffset, photoTone },
  };
}

export function validateMemoryInput(raw: {
  authorName?: string;
  relationTag?: string;
  body?: string;
}): ValidationResult<{ authorName: string; relationTag: string; body: string }> {
  const rawAuthor = String(raw.authorName ?? '').trim().slice(0, 40);
  const authorName = rawAuthor || 'فاعل خير';
  const relationTag = String(raw.relationTag ?? '').trim().slice(0, 40);
  const body = String(raw.body ?? '').trim();
  if (body.length < 4) {
    return { ok: false, error: 'اكتب موقفاً طيباً أو دعاءً لا يقل عن 4 أحرف.' };
  }
  if (body.length > 500) {
    return { ok: false, error: 'المشاركة طويلة — الحد الأقصى 500 حرف.' };
  }
  return { ok: true, data: { authorName, relationTag, body } };
}

export function isValidWebPDataSize(mimeType: string, byteSize: number): boolean {
  if (!ALLOWED_PHOTO_MIMES.has(mimeType)) return false;
  return byteSize > 0 && byteSize <= MAX_PHOTO_BYTES;
}

export function buildWhatsAppActivationUrl(
  supportWhatsApp: string,
  name: string,
  slug: string,
  siteOrigin?: string,
): string | null {
  const digits = supportWhatsApp.replace(/\D+/g, '');
  if (digits.length < 8) return null;
  const base = (siteOrigin ?? '').replace(/\/+$/, '');
  const linkLine = base ? `${base}/${slug}` : `/${slug}`;
  const text = `السلام عليكم، أنشأت صفحة صدقة جارية باسم "${name}" وأرجو تفعيلها:\n${linkLine}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
