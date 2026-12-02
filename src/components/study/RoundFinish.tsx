/* Shown when a study round ends — port of
   Features/Flashcards/SetDetail/Views/FlashcardRoundFinishView.swift.

   Top to bottom, as on iOS: a party-popper badge on two soft rings, "Round
   completed!" with a line under it, a card with three counts (known / total /
   learning), and two wide action cards — study the learning cards again, or
   restart (which clears the set's saved progress, so the caller confirms it
   first).

   iOS gives this its own close button. Here it sits inside screens that already
   have one (the full-screen card's top bar) or need none (the set page), so it
   is left out. Everything is coloured by the set's theme, like the rest of the
   study screens. */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowClockwise,
  ArrowsClockwise,
  BookOpen,
  CaretRight,
  Check,
  Confetti,
  X,
} from '@phosphor-icons/react';

import type { SetTheme } from '@/lib/setColors';

interface RoundFinishProps {
  known: number;
  total: number;
  learning: number;
  /** False when no card is saved as Studied — nothing to study again. */
  canStudyLearning: boolean;
  theme: SetTheme;
  onStudyLearning: () => void;
  onRestart: () => void;
}

/** `color` at `percent` strength — SwiftUI's `.opacity()` on a fill. */
const fade = (color: string, percent: number) =>
  `color-mix(in srgb, ${color} ${percent}%, transparent)`;

export const RoundFinish = ({
  known,
  total,
  learning,
  canStudyLearning,
  theme,
  onStudyLearning,
  onRestart,
}: RoundFinishProps) => {
  const { t } = useTranslation();

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-col items-center gap-[26px] py-2 lg:gap-[34px]">
      {/* Header */}
      <div className="flex flex-col items-center gap-[18px] text-center lg:gap-[22px]">
        <span className="relative grid size-[112px] place-items-center lg:size-[142px]">
          <span
            aria-hidden
            className="absolute inset-0 rounded-full"
            style={{ background: fade(theme.softAccent, 42) }}
          />
          <span
            aria-hidden
            className="absolute size-[82px] rounded-full lg:size-[104px]"
            style={{ background: fade(theme.softAccent, 38) }}
          />
          <Confetti
            aria-hidden
            weight="fill"
            className="relative size-[42px] -rotate-12 lg:size-[52px]"
            style={{ color: theme.accent }}
          />
        </span>

        <div className="flex flex-col items-center gap-2 lg:gap-3">
          <h2
            className="text-[32px] leading-tight font-bold lg:text-[42px]"
            style={{ color: theme.titleColor }}
          >
            {t('study.roundCompleted')}
          </h2>
          <p
            className="max-w-[330px] text-[15px] leading-[1.45] font-semibold lg:max-w-[520px] lg:text-[18px]"
            style={{ color: theme.mutedTextColor }}
          >
            {t('study.roundCompletedSubtitle')}
          </p>
        </div>
      </div>

      {/* Stats */}
      <div
        className="flex w-full items-center rounded-[28px] px-3.5 py-[26px] lg:rounded-[36px] lg:px-6 lg:py-[34px]"
        style={{
          background: theme.sectionBackground,
          border: `1px solid ${fade('var(--color-surface)', 90)}`,
          boxShadow: `0 12px 24px ${theme.shadowColor}`,
        }}
      >
        <StatItem
          count={known}
          title={t('study.statKnown')}
          icon={<Check weight="bold" />}
          theme={theme}
        />
        <StatDivider theme={theme} />
        <StatItem
          count={total}
          title={t('study.statTotal')}
          icon={<BookOpen weight="bold" />}
          theme={theme}
          isMuted
        />
        <StatDivider theme={theme} />
        <StatItem
          count={learning}
          title={t('study.statLearning')}
          icon={<X weight="bold" />}
          theme={theme}
        />
      </div>

      {/* Actions. With no card left to learn the first one stays in place,
          says so and is greyed out, so the screen does not change shape. */}
      <div className="flex w-full flex-col gap-3.5 lg:gap-[18px]">
        <ActionCard
          title={t('study.reviewLearning')}
          subtitle={canStudyLearning ? t('study.reviewLearningSubtitle') : t('study.noLearningLeft')}
          icon={<ArrowsClockwise weight="bold" />}
          theme={theme}
          isPrimary
          disabled={!canStudyLearning}
          onClick={onStudyLearning}
        />
        <ActionCard
          title={t('study.restartAll')}
          subtitle={t('study.restartAllSubtitle')}
          icon={<ArrowClockwise weight="bold" />}
          theme={theme}
          onClick={onRestart}
        />
      </div>
    </div>
  );
};

const StatItem = ({
  count,
  title,
  icon,
  theme,
  isMuted = false,
}: {
  count: number;
  title: string;
  icon: ReactNode;
  theme: SetTheme;
  isMuted?: boolean;
}) => (
  <div className="flex min-w-0 flex-1 flex-col items-center gap-2.5 lg:gap-[13px]">
    <span
      className="text-[28px] leading-none font-bold tabular-nums lg:text-[36px]"
      style={{ color: isMuted ? theme.mutedTextColor : theme.titleColor }}
    >
      {count}
    </span>
    <span
      className="max-w-full truncate text-[13px] font-semibold lg:text-[15px]"
      style={{ color: theme.mutedTextColor }}
    >
      {title}
    </span>
    <span
      aria-hidden
      className="grid size-10 place-items-center rounded-full text-[16px] lg:size-12 lg:text-[20px]"
      style={{
        background: fade(theme.softAccent, 55),
        color: isMuted ? theme.mutedTextColor : theme.accent,
      }}
    >
      {icon}
    </span>
  </div>
);

const StatDivider = ({ theme }: { theme: SetTheme }) => (
  <span
    aria-hidden
    className="h-[76px] w-px shrink-0 lg:h-[92px]"
    style={{ background: fade(theme.softBorderColor, 75) }}
  />
);

const ActionCard = ({
  title,
  subtitle,
  icon,
  theme,
  isPrimary = false,
  disabled = false,
  onClick,
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  theme: SetTheme;
  isPrimary?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="flex w-full items-center gap-4 rounded-3xl px-5 py-5 text-left transition-transform hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-55 lg:gap-5 lg:rounded-[30px] lg:px-7 lg:py-6"
    style={{
      background: isPrimary ? theme.sectionBackground : fade(theme.fieldBackground, 72),
      border: `1.3px solid ${fade(theme.softBorderColor, isPrimary ? 95 : 55)}`,
      boxShadow: `0 8px 16px ${fade(theme.shadowColor, isPrimary ? 60 : 30)}`,
    }}
  >
    <span
      aria-hidden
      className="grid size-12 shrink-0 place-items-center rounded-full text-[20px] lg:size-[58px] lg:text-[24px]"
      style={{
        background: isPrimary ? fade(theme.softAccent, 70) : fade('var(--color-surface)', 80),
        color: isPrimary ? theme.accent : theme.mutedTextColor,
      }}
    >
      {icon}
    </span>
    <span className="flex min-w-0 flex-1 flex-col gap-[5px] lg:gap-[7px]">
      <span
        className="text-[18px] leading-tight font-bold lg:text-[22px]"
        style={{ color: isPrimary ? theme.titleColor : theme.mutedTextColor }}
      >
        {title}
      </span>
      <span
        className="line-clamp-2 text-[13px] leading-snug font-semibold lg:text-[15px]"
        style={{ color: theme.mutedTextColor }}
      >
        {subtitle}
      </span>
    </span>
    <CaretRight
      aria-hidden
      weight="bold"
      className="size-[18px] shrink-0 lg:size-[22px]"
      style={{ color: isPrimary ? theme.titleColor : theme.mutedTextColor }}
    />
  </button>
);
