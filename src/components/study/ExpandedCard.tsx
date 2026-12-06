/* The full-screen flashcard — port of
   Features/Flashcards/SetDetail/StudyCard/FlashcardExpandedView.swift.

   This screen earns its place twice over. It is the only place a card's IMAGE
   is ever shown — the picture you attach when building a set had, until now,
   no way back onto the screen — and the only place the example sentence
   appears. (iOS does not show the example here either; there is room for it at
   this size and nowhere else on the web, so it is a deliberate addition.)

   No state of its own: the caller passes the set page's study controller
   (useStudySession), so a card answered here is the same card answered behind
   the overlay, and both save through the one progress store. Swipes and keys
   go through the same calls the buttons under the small card use. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { ArrowUUpLeft, SpeakerHigh, X } from '@phosphor-icons/react';

import { Icon } from '@/components/primitives/Icon';
import { RoundFinish } from '@/components/study/RoundFinish';
import { StudyProgress } from '@/components/study/StudyProgress';
import type { CardStudy } from '@/hooks/useStudySession';
import { dealFromOutcome, dealMotion, type DealFrom } from '@/lib/cardDeal';
import { swipeOutcome } from '@/lib/cardSwipe';
import type { Flashcard } from '@/lib/models';
import { speak } from '@/lib/speech';
import { isTypingTarget, isUndoKey } from '@/lib/studyKeys';
import type { SetTheme } from '@/lib/setColors';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface ExpandedCardProps {
  open: boolean;
  study: CardStudy;
  theme: SetTheme;
  onClose: () => void;
  /** Asks before clearing the set's progress — the page owns that dialog. */
  onRequestRestart: () => void;
  /** True while a dialog sits on top and owns the keyboard. */
  isSuspended?: boolean;
}

export const ExpandedCard = ({
  open,
  study,
  theme,
  onClose,
  onRequestRestart,
  isSuspended = false,
}: ExpandedCardProps) => {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  /* Stays on while a dialog sits over it: the newer one takes Tab over. */
  useFocusTrap(dialogRef, open);
  const { state, card, stats } = study;

  /* Which side the next card should be dealt in from. */
  const [dealFrom, setDealFrom] = useState<DealFrom>(null);
  const prefersReducedMotion = useReducedMotion();

  /* The slide-in is driven by animation controls rather than by remounting the
     card under a new key. A keyed remount inside AnimatePresence breaks its
     bookkeeping: after a single answer the overlay's exit animation never
     completed, so closing left an invisible full-screen dialog in the DOM,
     eating every click on the page behind it. Same effect, one element that
     never unmounts. */
  const slide = useAnimationControls();
  const cardId = card?.id ?? 'empty';

  const { answer: answerCard, back, flip } = study;
  const answer = useCallback(
    (outcome: 'known' | 'unknown') => {
      if (!card || state.isShowingRoundFinish) return;
      setDealFrom(dealFromOutcome(outcome));
      answerCard(outcome);
    },
    [card, state.isShowingRoundFinish, answerCard],
  );

  const hasPrevious = study.canGoBack;

  /* The previous card comes back in from the left, the way you would pull it
     back off the pile you had dealt it onto. */
  const goBack = useCallback(() => {
    if (!hasPrevious) return;
    setDealFrom('left');
    back();
  }, [hasPrevious, back]);

  useEffect(() => {
    if (!open || isSuspended) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (isUndoKey(event)) {
        event.preventDefault();
        goBack();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        answer('known');
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        answer('unknown');
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        goBack();
      } else if (event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        flip();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, isSuspended, answer, goBack, flip, onClose]);

  useEffect(() => {
    if (!open) return;
    void slide.start(dealMotion(dealFrom, prefersReducedMotion ?? false));
    /* `dealFrom` is deliberately not a dependency: it is set in the same event
       as the card change, and listing it would replay the deal when only the
       direction changed. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId, open, slide, prefersReducedMotion]);

  /* The summary belongs to a tracked round only (iOS shows it when
     trackProgress && isShowingRoundFinish). It is the same round as the small
     card's, so a round finished there opens here on its summary too. */
  const showRoundFinish = state.trackProgress && state.isShowingRoundFinish;

  /* The page behind must not scroll while a full-screen overlay is up. */
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const isFlipped = state.isShowingTranslation;

  const faceStyle = {
    background: theme.previewBackground,
    /* The card's own rim. A literal white here is a bright frame around a dark
       card on a dark page — the one place the dark-theme sweep missed, because
       it is an inline rgba rather than a bg-white class. */
    border: `6px solid color-mix(in srgb, var(--color-surface) 90%, transparent)`,
    boxShadow: `0 16px 28px ${theme.shadowColor}`,
    backfaceVisibility: 'hidden' as const,
    WebkitBackfaceVisibility: 'hidden' as const,
  };

  /* Same trick as StudyCard: opacity bound to the flip state, because some
     browsers fail to cull the reverse face under Motion's 3D transform and it
     bleeds through the front. */
  const face = (text: string, sublabel: string, lang: string, visible: boolean) => (
    <div
      className="absolute inset-0 flex flex-col items-center overflow-hidden rounded-[34px] px-6 pt-10 pb-8 lg:rounded-[44px] lg:px-10 lg:pt-14"
      style={{
        ...faceStyle,
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? 'auto' : 'none',
      }}
    >
      <div className="flex shrink-0 flex-col items-center gap-2">
        <span
          className="line-clamp-3 text-center text-[34px] leading-tight font-bold lg:text-[46px] xl:text-[56px]"
          style={{ color: theme.titleColor }}
        >
          {text || t('study.noTranslation')}
        </span>
        <span
          className="text-[13px] font-semibold lg:text-[16px] xl:text-[18px]"
          style={{ color: theme.mutedTextColor }}
        >
          {sublabel}
        </span>
      </div>

      <div className="flex min-h-0 w-full flex-1 items-center justify-center py-4">
        <CardImageArea card={card} theme={theme} />
      </div>

      {card?.example ? (
        <p
          /* Right padding keeps the sentence clear of the speaker button,
             which floats over this corner of the card. */
          className="line-clamp-2 w-full shrink-0 rounded-xl py-2 pr-14 pl-3.5 text-center text-[14px] leading-[1.45] font-medium lg:text-[16px]"
          style={{ background: theme.softAccent, color: theme.accent }}
        >
          {t('study.exampleFormat', { text: card.example })}
        </p>
      ) : null}

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          speak(text, lang);
        }}
        aria-label={t('study.speak')}
        className="absolute right-5 bottom-5 grid size-12 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none lg:right-8 lg:bottom-8"
        style={{ color: theme.accent }}
      >
        <SpeakerHigh size={26} weight="fill" />
      </button>
    </div>
  );

  if (!open) return null;

  return (
    <motion.div
      /* No AnimatePresence, and therefore no exit animation. That is a
         deliberate trade, made after this screen shipped a bug: leaving
         full screen stopped every button on the page behind it responding.

         AnimatePresence waits for each motion child inside it to report its
         exit before it removes the wrapper. Two things in here unmount
         while the overlay is open — the card, when you answer one and the
         next takes its place, and the whole card slot, when the round-end
         summary replaces it. Either one left the wrapper waiting for a
         child that no longer existed, so the exit never completed and the
         overlay stayed in the DOM at opacity 0: invisible, full-screen and
         swallowing every click.

         Fading out on close is worth less than a dialog that always
         closes. Opening still animates. */
      className="fixed inset-0 z-[70] flex flex-col overflow-hidden lg:items-center lg:justify-center lg:bg-black/35 lg:p-8 lg:backdrop-blur-sm"
      style={{ background: theme.screenBackground }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('study.expandedTitle')}
    >
      {/* From lg the whole thing becomes a capped panel on a dimmed page,
          rather than a phone screen stretched across a monitor. */}
      {/* A definite height, not `auto`: the card below fills its share of
          it, and without one the whole column collapses to the height of
          the picture and swallows the word and the example. */}
      <div
        /* The panel's height is what sizes the card — the card takes the
           space left over and its 3:4 ratio turns that into a width. So the
           ceiling here IS the card's ceiling, and at 780px it left a big
           monitor mostly empty. It rises with the viewport now, and the width
           cap rises with it so the panel still hugs the card rather than
           stretching the progress bar past it. */
        className="flex h-full w-full flex-col lg:h-[min(94dvh,1040px)] lg:max-w-[min(88vw,760px)] lg:rounded-[36px] lg:p-8"
        style={{ background: theme.screenBackground }}
      >
        <div className="flex shrink-0 items-center justify-between px-5 pt-4 lg:px-0 lg:pt-0">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('study.close')}
            className="grid size-10 place-items-center rounded-full shadow-[0_5px_10px_rgba(0,0,0,0.06)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none lg:size-12"
            style={{ background: theme.fieldBackground, color: theme.titleColor }}
          >
            <X size={16} weight="bold" />
          </button>
          <button
            type="button"
            onClick={goBack}
            disabled={!hasPrevious}
            aria-label={t('study.previousCard')}
            title={t('study.previousCard')}
            className="grid size-10 place-items-center rounded-full shadow-[0_5px_10px_rgba(0,0,0,0.06)] transition-[transform,opacity] hover:-translate-y-0.5 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none lg:size-12"
            style={{ background: theme.fieldBackground, color: theme.titleColor }}
          >
            <ArrowUUpLeft size={18} weight="bold" />
          </button>
        </div>

        {showRoundFinish ? (
          <div className="flex flex-1 items-center justify-center overflow-y-auto p-5">
            <RoundFinish
              known={stats.known}
              total={stats.total}
              learning={stats.learning}
              canStudyLearning={study.learningCount > 0}
              theme={theme}
              onStudyLearning={study.studyLearning}
              onRestart={onRequestRestart}
            />
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 items-center justify-center px-5 py-4 lg:px-6">
              <motion.div
                /* On a phone the card fills the screen, which is portrait
                   already. On a desktop it used to fill the panel's width
                   too and came out wider than it was tall — a banner, not a
                   flashcard. From lg the height leads and the ratio sets
                   the width, so it keeps a card's proportions whatever the
                   window does. */
                className="relative h-full min-h-[340px] w-full cursor-pointer [perspective:1600px] lg:aspect-[3/4] lg:h-full lg:max-w-full lg:min-h-0 lg:w-auto"
                drag="x"
                dragSnapToOrigin
                dragElastic={0.55}
                onDragEnd={(_, info) => {
                  const outcome = swipeOutcome({
                    dx: info.offset.x,
                    dy: info.offset.y,
                  });
                  if (outcome) answer(outcome);
                }}
                onClick={flip}
                animate={slide}
              >
                <motion.div
                  className="relative h-full w-full [transform-style:preserve-3d]"
                  animate={{ rotateY: isFlipped ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                >
                  {face(card?.word ?? '', t('study.cardSubWord'), 'en-US', !isFlipped)}
                  {/* pointer-events-none: this wrapper lies over the front
                      face, so without it every press on the word side —
                      the speaker included — landed here and flipped the
                      card. The face inside turns its own events back on
                      while it is the one showing. */}
                  <div className="pointer-events-none absolute inset-0 [transform:rotateY(180deg)]">
                    {face(
                      card?.translation ?? '',
                      t('study.cardSubTranslation'),
                      'uk-UA',
                      isFlipped,
                    )}
                  </div>
                </motion.div>
              </motion.div>
            </div>

            {state.trackProgress && (
              <div className="shrink-0 px-6 pt-2 pb-7 lg:px-16 lg:pb-4">
                <StudyProgress stats={stats} theme={theme} />
              </div>
            )}
          </>
        )}
      </div>
</motion.div>
  );
};

/* iOS draws a rotated blob and two sparkles behind the picture, so an image
   with a transparent or awkward edge still sits on something deliberate. */
const CardImageArea = ({
  card,
  theme,
}: {
  card: Flashcard | null;
  theme: SetTheme;
}) => (
  /* Height comes from the flex slot, not from an aspect ratio — an aspect
     ratio here forces a height the card may not have and pushes the word off
     the top of it. */
  <div className="relative flex h-full w-full max-w-[300px] items-center justify-center lg:max-w-[420px]">
    <span
      aria-hidden
      className="absolute inset-0 -rotate-[8deg] rounded-[42%_58%_45%_55%/55%_45%_58%_42%]"
      style={{ background: theme.softAccent, opacity: 0.78 }}
    />
    <Icon
      name="sparkle"
      aria-hidden
      className="absolute top-[6%] left-[6%] size-5"
      style={{ color: theme.accent, opacity: 0.26 }}
    />
    <Icon
      name="sparkle"
      aria-hidden
      className="absolute right-[6%] bottom-[16%] size-4"
      style={{ color: theme.accent, opacity: 0.23 }}
    />
    {card?.imageURL ? (
      <img
        src={card.imageURL}
        alt=""
        className="relative max-h-full max-w-[68%] rounded-2xl object-contain"
      />
    ) : (
      <Icon
        name="hand.wave.fill"
        aria-hidden
        className="relative size-[46%]"
        style={{ color: theme.accent, opacity: 0.9 }}
      />
    )}
  </div>
);
