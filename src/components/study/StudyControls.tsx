/* Previous / Flip / Next under the study card. Keyboard: ← previous, → next,
   Space flips.

   These only page through the set — nothing is recorded. Answering ("I knew
   it" / "Still learning") lives in the full-screen card, which counts the
   round and ends it with a summary. Here you just leaf through the words, so
   the arrows are neutral: no red and green that would read as right and
   wrong. */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, ArrowsClockwise } from '@phosphor-icons/react';

interface StudyControlsProps {
  onPrev: () => void;
  onNext: () => void;
  onFlip: () => void;
  /** False on the first card — there is nothing before it. */
  canPrev?: boolean;
  /** False on the last card — there is nothing after it. */
  canNext?: boolean;
  /** True while the full-screen card is up. That overlay listens for the same
      keys, and with both handlers live one press of → moved two cards. */
  isSuspended?: boolean;
}

export const StudyControls = ({
  onPrev,
  onNext,
  onFlip,
  canPrev = true,
  canNext = true,
  isSuspended = false,
}: StudyControlsProps) => {
  const { t } = useTranslation();

  useEffect(() => {
    if (isSuspended) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (canNext) onNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (canPrev) onPrev();
      } else if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        onFlip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPrev, onNext, onFlip, canPrev, canNext, isSuspended]);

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

      <button
        type="button"
        onClick={onFlip}
        aria-label={t('study.flip')}
        className="grid size-[54px] shrink-0 place-items-center rounded-full bg-(--color-surface) text-(--color-cs-text-muted) shadow-[0_4px_10px_rgba(0,0,0,0.06)] transition-transform hover:-translate-y-0.5 active:scale-[0.96] focus-visible:outline-none"
      >
        <ArrowsClockwise size={20} weight="bold" />
      </button>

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
