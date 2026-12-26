import { ALLOWED_PHOTO_MIMES, MAX_PHOTO_BYTES, TARGET_PHOTO_BYTES } from '../shared/validation';

/**
 * Compresses an uploaded image client-side to WebP (<= 640px, targeting <= 150 KB).
 * Keeps Worker CPU minimal and stays well inside D1 Free-Tier quotas.
 */
export async function compressPortraitImage(file: File): Promise<{ ok: true; dataUrl: string; byteSize: number } | { ok: false; error: string }> {
  if (!ALLOWED_PHOTO_MIMES.has(file.type)) {
    return { ok: false, error: 'يرجى اختيار صورة بصيغة WebP أو JPG أو PNG.' };
  }
  if (file.size > 10 * 1024 * 1024) {
    return { ok: false, error: 'حجم الصورة كبير جداً — اختر صورة أقل من 10 ميجابايت.' };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { ok: false, error: 'تعذّر قراءة الصورة — جرّب صورة تانية بصيغة JPG أو PNG أو WebP.' };
  }
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return { ok: false, error: 'تعذّر معالجة الصورة في هذا المتصفح.' };
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const qualities = [0.82, 0.72, 0.6, 0.48];
  let bestUrl = '';
  let bestSize = Infinity;

  for (const q of qualities) {
    const url = canvas.toDataURL('image/webp', q);
    const b64 = url.split(',')[1] ?? '';
    const bytes = Math.floor((b64.length * 3) / 4);
    bestUrl = url;
    bestSize = bytes;
    if (bytes <= TARGET_PHOTO_BYTES) break;
  }

  if (bestSize > MAX_PHOTO_BYTES || !bestUrl.startsWith('data:image/webp;base64,')) {
    const jpgUrl = canvas.toDataURL('image/jpeg', 0.72);
    const jpgB64 = jpgUrl.split(',')[1] ?? '';
    const jpgBytes = Math.floor((jpgB64.length * 3) / 4);
    if (jpgBytes <= MAX_PHOTO_BYTES) {
      return { ok: true, dataUrl: jpgUrl, byteSize: jpgBytes };
    }
    return { ok: false, error: 'تعذّر تصغير الصورة تحت الحد المسموح (300 كيلوبايت).' };
  }

  return { ok: true, dataUrl: bestUrl, byteSize: bestSize };
}
