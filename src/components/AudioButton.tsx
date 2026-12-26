import { useEffect, useRef, useState } from 'react';
import { Volume2, Square } from 'lucide-react';

/**
 * One-tap audio player for Surah Al-Fajr (27-30).
 * Rendered ONLY when `audioEnabled` is true (clip at /audio/fajr-27-30.mp3).
 */
export function AudioButton({ enabled }: { enabled: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState('');

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  if (!enabled) return null;

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      el.currentTime = 0;
      setPlaying(false);
      setProgress(0);
      setNote('تم الإيقاف.');
      return;
    }
    setNote('');
    el.play()
      .then(() => {
        setPlaying(true);
      })
      .catch(() => {
        setPlaying(false);
        setNote('تعذّر تشغيل التلاوة حالياً.');
      });
  };

  return (
    <div className="mb-7 flex flex-col items-center gap-2">
      <audio
        ref={audioRef}
        src="/audio/fajr-27-30.mp3"
        preload="none"
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          if (a.duration > 0) setProgress((a.currentTime / a.duration) * 100);
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setNote('انتهت التلاوة.');
        }}
        onError={() => {
          setPlaying(false);
          setNote('ملف التلاوة غير متاح حالياً.');
        }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-pressed={playing}
        className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-5 text-sm font-medium transition-colors ${
          playing
            ? 'border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--gold)]'
            : 'border-[var(--border-control)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--gold)] hover:text-[var(--ink)]'
        }`}
      >
        {playing ? (
          <Square className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
        ) : (
          <Volume2 className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
        )}
        <span>{playing ? 'إيقاف التلاوة' : 'استمع لتلاوة · سورة الفجر'}</span>
      </button>
      <p className="m-0 text-xs text-[var(--ink-soft)]">بصوت الشيخ عبد الباسط عبد الصمد</p>
      <div
        className={`h-[2px] w-44 overflow-hidden rounded-full bg-[var(--border)] transition-opacity ${
          playing ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      >
        <div className="h-full bg-[var(--gold)]" style={{ width: `${progress}%` }} />
      </div>
      {note && (
        <p role="status" aria-live="polite" className="m-0 text-sm text-[var(--ink-soft)]">
          {note}
        </p>
      )}
    </div>
  );
}
