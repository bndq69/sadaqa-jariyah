import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Gender } from '../shared/dates';
import { getGenderCopy, getVerifiedDuas } from '../shared/duas';

export function DuaStepper({ gender, fullName }: { gender: Gender; fullName: string }) {
  const duas = getVerifiedDuas(gender, fullName);
  const copy = getGenderCopy(gender);
  const [index, setIndex] = useState(0);
  const current = duas[index];

  const prev = () => setIndex((i) => (i - 1 + duas.length) % duas.length);
  const next = () => setIndex((i) => (i + 1) % duas.length);

  return (
    <section aria-labelledby="dua-heading">
      <div className="mb-6 text-center">
        <h2 id="dua-heading" className="font-serif-ar m-0 mb-2 text-[clamp(1.5rem,3.6vw,1.875rem)] font-bold leading-snug text-[var(--ink)]">
          {copy.duaHeading}
        </h2>
        <p className="m-0 text-sm text-[var(--ink-muted)] sm:text-base">{copy.duaSub}</p>
      </div>

      <div className="rounded-2xl border border-[var(--border-arch)] bg-[var(--surface)] px-6 pb-6 pt-8 text-center sm:px-9 sm:pb-7 sm:pt-10">
        <p
          className={`font-serif-ar m-0 mb-4 leading-[2.1] ${
            current.isQuran
              ? 'text-[clamp(1.22rem,2.9vw,1.48rem)] text-[var(--gold)]'
              : 'text-[clamp(1.3rem,3.1vw,1.6rem)] text-[var(--ink)]'
          }`}
        >
          {current.text}
        </p>
        <p
          className={`m-0 mb-6 text-sm ${
            current.isQuran ? 'font-normal text-[var(--ink-soft)]' : 'font-medium text-[var(--gold)]'
          }`}
        >
          {current.source}
        </p>

        {/* Minimal RTL arrows: previous points right, next points left */}
        <div className="flex items-center justify-center gap-6 border-t border-[var(--border)] pt-4">
          <button
            type="button"
            onClick={prev}
            aria-label="الدعاء السابق"
            className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-[var(--border-control)] bg-transparent text-[var(--ink-muted)] transition-colors hover:border-[var(--gold)] hover:bg-[var(--gold-soft)] hover:text-[var(--gold)]"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </button>
          <span dir="ltr" className="tabular-nums min-w-[52px] text-center text-sm text-[var(--ink-soft)]">
            {index + 1} / {duas.length}
          </span>
          <button
            type="button"
            onClick={next}
            aria-label="الدعاء التالي"
            className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-[var(--border-control)] bg-transparent text-[var(--ink-muted)] transition-colors hover:border-[var(--gold)] hover:bg-[var(--gold-soft)] hover:text-[var(--gold)]"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
