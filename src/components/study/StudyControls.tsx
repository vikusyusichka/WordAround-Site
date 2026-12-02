/* The row under the small study card. Two modes, following the Track progress
   switch:

   - Progress tracked: "Don't know" (red) · Flip · "Know" (green). Answers are
     kept, exactly as in the full-screen card. Keys: ← don't know, → know,
     Space flips, Ctrl/Cmd+Z takes the last answer back.
   - Progress off: neutral arrows that only page through the set — no red and
     green that would read as right and wrong. Keys: ← / → page, Space flips. */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, ArrowsClockwise, Check, X } from '@phosphor-icons/react';

import { isTypingTarget, isUndoKey } from '@/lib/studyKeys';

interface StudyControlsProps {
  /** Answer mode (progress tracked) or paging mode. */
  mode?: 'answer' | 'page';
  onPrev: () => void;
  onNext: () => void;
  onFlip: () => void;
  /** Answer mode only. */
  onKnow?: () => void;
  onDontKnow?: () => void;
  onUndo?: () => void;
  /** False on the first card — there is nothing before it. */
  canPrev?: boolean;
  /** False on the last card — there is nothing after it. */
  canNext?: boolean;
  /** True while something on top owns the keyboard — the full-screen card
      (which listens for the same keys: with both live one → moved two cards)
      or a dialog. */
  isSuspended?: boolean;
}

export const StudyControls = ({
  mode = 'page',
  onPrev,
  onNext,
  onFlip,
  onKnow,
  onDontKnow,
  onUndo,
  canPrev = true,
  canNext = true,
  isSuspended = false,
}: StudyControlsProps) => {
  const { t } = useTranslation();

  useEffect(() => {
    if (isSuspended) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (isUndoKey(e)) {
        if (mode === 'answer' && onUndo) {
          e.preventDefault();
          onUndo();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (mode === 'answer') onKnow?.();
        else if (canNext) onNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (mode === 'answer') onDontKnow?.();
        else if (canPrev) onPrev();
      } else if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        onFlip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onPrev, onNext, onFlip, onKnow, onDontKnow, onUndo, canPrev, canNext, isSuspended]);

  const flipButton = (
    <button
      type="button"
      onClick={onFlip}
      aria-label={t('study.flip')}
      className="grid size-[54px] shrink-0 place-items-center rounded-full bg-(--color-surface) text-(--color-cs-text-muted) shadow-[0_4px_10px_rgba(0,0,0,0.06)] transition-transform hover:-translate-y-0.5 active:scale-[0.96] focus-visible:outline-none"
    >
      <ArrowsClockwise size={20} weight="bold" />
    </button>
  );

  if (mode === 'answer') {
    /* Tighter on a phone: at 375px each button gets ~130px, and the full
       padding cut "Don't know" short. */
    const answerClass =
      'flex h-[56px] min-w-0 max-w-[240px] flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 text-[14px] font-bold shadow-[0_4px_10px_rgba(0,0,0,0.06)] transition-transform hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none sm:gap-2 sm:px-4 sm:text-[15px] md:text-[16px]';
    return (
      <div className="flex items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onDontKnow}
          className={answerClass}
          style={{
            background: 'var(--color-cs-red-preview)',
            border: '1.5px solid color-mix(in srgb, var(--color-cs-red) 40%, transparent)',
            color: 'var(--color-cs-red-title)',
          }}
          title={`${t('study.dontKnow')} (←)`}
        >
          <X size={18} weight="bold" aria-hidden className="shrink-0" />
          <span className="truncate">{t('study.dontKnow')}</span>
        </button>

        {flipButton}

        <button
          type="button"
          onClick={onKnow}
          className={answerClass}
          style={{
            background: 'var(--color-cs-green-preview)',
            border: '1.5px solid color-mix(in srgb, var(--color-cs-green) 55%, transparent)',
            color: 'var(--color-cs-green-title)',
          }}
          title={`${t('study.know')} (→)`}
        >
          <Check size={18} weight="bold" aria-hidden className="shrink-0" />
          <span className="truncate">{t('study.know')}</span>
        </button>
      </div>
    );
  }

  const arrowClass =
    'flex h-[54px] max-w-[220px] flex-1 items-center justify-center rounded-full bg-(--color-surface) text-(--color-cs-text-muted) shadow-[0_4px_10px_rgba(0,0,0,0.06)] transition-[transform,opacity] hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none';

  return (
    <div className="flex items-center justify-center gap-2.5">
      <button
        type="button"
        onClick={onPrev}
        disabled={!canPrev}
        aria-label={t('study.previousCard')}
        title={t('study.previousCard')}
        className={arrowClass}
      >
        <ArrowLeft size={22} weight="bold" />
      </button>

      {flipButton}

      <button
        type="button"
        onClick={onNext}
        disabled={!canNext}
        aria-label={t('study.nextCard')}
        title={t('study.nextCard')}
        className={arrowClass}
      >
        <ArrowRight size={22} weight="bold" />
      </button>
    </div>
  );
};
