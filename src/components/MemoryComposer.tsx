import { useState, type FormEvent } from 'react';
import { AlertCircle, Check, Loader2 } from 'lucide-react';
import type { Gender } from '../shared/dates';
import { getGenderCopy, getRelationOptions } from '../shared/duas';
import { validateMemoryInput } from '../shared/validation';

interface MemoryComposerProps {
  gender: Gender;
  onSubmitMemory: (data: { authorName: string; relationTag: string; body: string }) => Promise<{ ok: true } | { ok: false; error: string }>;
  isDemo?: boolean;
}

export function MemoryComposer({ gender, onSubmitMemory, isDemo = false }: MemoryComposerProps) {
  const copy = getGenderCopy(gender);
  const relations = getRelationOptions(gender);
  const [authorName, setAuthorName] = useState('');
  const [relationTag, setRelationTag] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setOkMsg('');

    const parsed = validateMemoryInput({ authorName, relationTag, body });
    if (!parsed.ok) {
      setErrorMsg(parsed.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmitMemory(parsed.data);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setAuthorName('');
      setRelationTag('');
      setBody('');
      setOkMsg(
        isDemo
          ? 'وصلت المشاركة في المعاينة بس ومش هتتحفظ.'
          : 'وصلت مشاركتك، جزاك الله خيراً.',
      );
    } catch {
      setErrorMsg('تعذّر إرسال المشاركة حالياً — تأكد من الاتصال وحاول مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8"
    >
      <h3 className="font-serif-ar m-0 text-xl font-bold text-[var(--ink)]">{copy.composerTitle}</h3>

      <div className="grid gap-2">
        <label htmlFor="memory-author" className="text-sm font-medium text-[var(--ink-muted)]">
          الاسم (اختياري)
        </label>
        <input
          id="memory-author"
          type="text"
          maxLength={40}
          value={authorName}
          onChange={(e) => setAuthorName(e.target.value)}
          placeholder="اتركه فارغاً ليظهر كـ فاعل خير"
          className="min-h-[44px] w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 py-2 text-base text-[var(--ink)] placeholder:text-[var(--ink-soft)]"
        />
      </div>

      <div className="grid gap-2">
        <span className="text-sm font-medium text-[var(--ink-muted)]">{copy.relationLabel}</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label={copy.relationLabel}>
          {relations.map((rel) => {
            const active = relationTag === rel;
            return (
              <button
                key={rel}
                type="button"
                aria-pressed={active}
                onClick={() => setRelationTag(active ? '' : rel)}
                className={`min-h-[44px] rounded-full border px-4 text-sm transition-colors ${
                  active
                    ? 'border-[var(--gold)] bg-[var(--gold-soft)] font-semibold text-[var(--gold)]'
                    : 'border-[var(--border-control)] bg-[var(--bg)] text-[var(--ink-muted)] hover:border-[var(--gold)] hover:text-[var(--ink)]'
                }`}
              >
                {rel}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-2">
        <label htmlFor="memory-body" className="text-sm font-medium text-[var(--ink-muted)]">
          موقف تفتكره أو دعاء من قلبك
        </label>
        <textarea
          id="memory-body"
          maxLength={500}
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={copy.memorialPlaceholder}
          className="min-h-[112px] w-full resize-y rounded-[10px] border border-[var(--border-control)] bg-[var(--bg)] px-4 py-3 text-base leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-soft)]"
        />
        <span dir="ltr" className="tabular-nums text-end text-sm text-[var(--ink-soft)]">
          {body.length} / 500
        </span>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-start gap-2 rounded-[10px] bg-[var(--err-bg)] px-4 py-3 text-sm text-[var(--err-ink)]">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {okMsg && (
        <div role="status" className="flex items-start gap-2 rounded-[10px] bg-[var(--ok-bg)] px-4 py-3 text-sm text-[var(--ok-ink)]">
          <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>{okMsg}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <p className="m-0 text-sm text-[var(--ink-soft)]">بتنزل بعد مراجعة الأسرة.</p>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--gold)] bg-transparent px-7 text-base font-semibold text-[var(--gold)] transition-colors hover:bg-[var(--gold)] hover:text-[var(--gold-ink)] disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span>{submitting ? 'جارٍ الإرسال...' : 'إرسال المشاركة'}</span>
        </button>
      </div>
    </form>
  );
}
