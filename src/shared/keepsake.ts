import {
  formatGregorianArabic,
  formatHijriArabic,
  formatMonthYearArabic,
  type Gender,
} from './dates';
import {
  CLOSING_HADITH,
  CLOSING_HADITH_REF,
  getGenderCopy,
  getVerifiedDuas,
  OPENING_ISTIRJAA,
  SURAH_FAJR_REF,
  SURAH_FAJR_VERSES,
} from './duas';
import type { PhotoTone } from './validation';

export interface KeepsakeInput {
  name: string;
  title: string;
  gender: Gender;
  birthDate: string | null;
  deathDate: string;
  hijriOffset: number;
  photoTone: PhotoTone;
  photoDataUrl: string | null;
  duaTotal: number;
  memories: Array<{
    authorName: string;
    relationTag: string;
    body: string;
    createdAt: string;
  }>;
  exportedAtIso: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeDataImage(url: string | null): string | null {
  if (!url) return null;
  if (/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return url;
  }
  return null;
}

/**
 * Generates a 100% self-contained single HTML file (zero external fonts/CDNs/scripts).
 * Works offline forever even if the domain disappears.
 */
export function buildKeepsakeHtml(input: KeepsakeInput): string {
  const copy = getGenderCopy(input.gender);
  const duas = getVerifiedDuas(input.gender, input.name);
  const safePhoto = safeDataImage(input.photoDataUrl);
  const nameEsc = escapeHtml(input.name);
  const titleEsc = escapeHtml(input.title);
  const exportDate = formatGregorianArabic(input.exportedAtIso.slice(0, 10));

  const datesHtml = [
    input.birthDate
      ? `<div class="date-row"><span>${escapeHtml(copy.bornLabel)}:</span><span class="tabular">${escapeHtml(formatGregorianArabic(input.birthDate))}</span><span class="hijri tabular">${escapeHtml(formatHijriArabic(input.birthDate, input.hijriOffset))}</span></div>`
      : '',
    `<div class="date-row"><span>${escapeHtml(copy.passedLabel)}:</span><span class="tabular">${escapeHtml(formatGregorianArabic(input.deathDate))}</span><span class="hijri tabular">${escapeHtml(formatHijriArabic(input.deathDate, input.hijriOffset))}</span></div>`,
  ]
    .filter(Boolean)
    .join('');

  const portraitHtml = safePhoto
    ? `<div class="portrait"><img src="${safePhoto}" alt="${nameEsc}" class="${input.photoTone === 'mono' ? 'mono' : 'natural'}" /></div>`
    : `<div class="emblem" aria-hidden="true"><svg width="64" height="64" viewBox="0 0 64 64" fill="none" stroke="#D4B782" stroke-width="1.2"><rect x="14" y="14" width="36" height="36"/><rect x="14" y="14" width="36" height="36" transform="rotate(45 32 32)"/><circle cx="32" cy="32" r="8"/></svg></div>`;

  const duasHtml = duas
    .map(
      (d) =>
        `<article class="dua-item${d.isQuran ? ' is-quran' : ''}"><p class="dua-text">${escapeHtml(d.text)}</p><p class="dua-src">${escapeHtml(d.source)}</p></article>`,
    )
    .join('');

  const memoriesHtml =
    input.memories.length > 0
      ? input.memories
          .map(
            (m) => `<article class="mem-card"><p class="mem-body">${escapeHtml(m.body)}</p><div class="mem-foot"><div><strong>${escapeHtml(m.authorName)}</strong>${m.relationTag ? `<span class="rel">· ${escapeHtml(m.relationTag)}</span>` : ''}</div><span class="mem-date tabular">${escapeHtml(formatMonthYearArabic(m.createdAt))}</span></div></article>`,
          )
          .join('')
      : `<p class="empty">${escapeHtml(copy.emptyMemories)}</p>`;

  const duaTotalNote =
    input.duaTotal > 0
      ? `<p class="dua-total tabular">عدد الدعوات المسجلة وقت حفظ النسخة: ${input.duaTotal}</p>`
      : '';

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>صدقة جارية — ${nameEsc} (نسخة محفوظة)</title>
<style>
  :root{--bg:#0E0D0C;--surface:#161412;--border:#2E2924;--arch:rgba(212,183,130,.28);--ink:#F2EDE4;--muted:#B5ABA0;--soft:#968B7F;--gold:#D4B782;}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font-family:'Segoe UI',Tahoma,Arial,sans-serif;font-size:16px;line-height:1.75;padding:32px 16px 64px}
  .wrap{max-width:680px;margin:0 auto}
  .serif{font-family:'Traditional Arabic','Amiri',Georgia,serif}
  .tabular{font-variant-numeric:tabular-nums}
  .hero{text-align:center;border:1px solid var(--arch);border-bottom:0;border-radius:200px 200px 0 0;padding:48px 24px 32px}
  .verse{color:var(--gold);font-size:1.35rem;line-height:2;margin:0 0 24px}
  .portrait,.emblem{width:156px;height:156px;margin:0 auto 24px;border-radius:999px;border:1px solid var(--arch);overflow:hidden;background:var(--surface);display:grid;place-items:center}
  .portrait img{width:100%;height:100%;object-fit:cover;display:block}
  .portrait img.mono{filter:grayscale(100%) contrast(1.1) brightness(.94)}
  h1{font-size:2.1rem;line-height:1.35;margin:0 0 8px}
  .title{color:var(--muted);margin:0 0 16px}
  .dates{display:grid;gap:6px;color:var(--soft);font-size:.95rem;margin-bottom:16px}
  .date-row{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 10px}
  .hijri{color:var(--muted)}
  .dua-total{color:var(--gold);font-size:.9rem;margin:16px 0 0}
  .divider{height:1px;background:linear-gradient(90deg,transparent,var(--arch),transparent);margin:40px 0}
  h2{text-align:center;font-size:1.6rem;margin:0 0 16px}
  .fajr{text-align:center;padding:8px 16px}
  .fajr .ref{color:var(--soft);font-size:.88rem;margin:0}
  .duas,.memories{display:grid;gap:16px}
  .dua-item,.mem-card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:20px 24px}
  .dua-item{text-align:center}
  .dua-text{font-family:'Traditional Arabic',Georgia,serif;font-size:1.35rem;line-height:2.05;margin:0 0 10px}
  .dua-item.is-quran .dua-text{color:var(--gold)}
  .dua-src{color:var(--gold);font-size:.88rem;margin:0}
  .dua-item.is-quran .dua-src{color:var(--soft)}
  .mem-card{border-inline-start:2px solid var(--arch)}
  .mem-body{margin:0 0 12px;white-space:pre-line}
  .mem-foot{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:.88rem;border-top:1px solid rgba(255,255,255,.06);padding-top:10px}
  .rel{color:var(--gold);margin-inline-start:8px}
  .mem-date,.empty,.foot-note,.hadith-src{color:var(--soft);font-size:.88rem}
  .empty{text-align:center}
  footer{text-align:center;padding-top:8px}
  .hadith{font-size:1.25rem;line-height:2;color:var(--muted);margin:0 0 8px}
  .foot-note{margin:24px 0 0}
</style>
</head>
<body>
<main class="wrap">
  <header class="hero">
    <p class="verse serif">${escapeHtml(OPENING_ISTIRJAA)}</p>
    ${portraitHtml}
    <h1 class="serif">${nameEsc}</h1>
    ${titleEsc ? `<p class="title">${titleEsc}</p>` : ''}
    <div class="dates">${datesHtml}</div>
    ${duaTotalNote}
  </header>
  <div class="divider"></div>
  <section class="fajr">
    <p class="verse serif">${escapeHtml(SURAH_FAJR_VERSES)}</p>
    <p class="ref">${escapeHtml(SURAH_FAJR_REF)}</p>
  </section>
  <div class="divider"></div>
  <section>
    <h2 class="serif">${escapeHtml(copy.duaHeading)}</h2>
    <div class="duas">${duasHtml}</div>
  </section>
  <div class="divider"></div>
  <section>
    <h2 class="serif">مواقف وذكريات ودعوات</h2>
    <div class="memories">${memoriesHtml}</div>
  </section>
  <div class="divider"></div>
  <footer>
    <p class="hadith serif">${escapeHtml(CLOSING_HADITH)}</p>
    <p class="hadith-src">${escapeHtml(CLOSING_HADITH_REF)}</p>
    <p class="foot-note tabular">نسخة ذكرى محفوظة للعمل بدون إنترنت — صُدّرت بتاريخ ${escapeHtml(exportDate)}.</p>
  </footer>
</main>
</body>
</html>`;
}
