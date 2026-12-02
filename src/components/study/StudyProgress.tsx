/* "3 / 10" over a Learning | ███░░ | Known bar — the round's progress, shown
   under the full-screen card (iOS FlashcardExpandedView) and, with progress
   tracked, under the small card too. One component so the two cannot drift. */
import { useTranslation } from 'react-i18next';

import type { RoundStats } from '@/lib/studySession';
import type { SetTheme } from '@/lib/setColors';

interface StudyProgressProps {
  stats: RoundStats;
  theme: SetTheme;
  /** Smaller type for the set page; full size in the full-screen card. */
  compact?: boolean;
}

export const StudyProgress = ({ stats, theme, compact = false }: StudyProgressProps) => {
  const { t } = useTranslation();

  const counter = (count: number, label: string) => (
    <span
      className={`flex shrink-0 flex-col items-center justify-center rounded-full bg-(--color-surface)/95 shadow-[0_5px_10px_rgba(0,0,0,0.05)] ${
        compact ? 'h-11 w-[68px]' : 'h-12 w-[72px] lg:h-14 lg:w-[92px]'
      }`}
      style={{ border: '1px solid color-mix(in srgb, var(--color-surface) 85%, transparent)' }}
    >
      <span
        className={`font-bold tabular-nums ${compact ? 'text-[15px]' : 'text-[15px] lg:text-[18px]'}`}
        style={{ color: theme.titleColor }}
      >
        {count}
      </span>
      <span
        className={`truncate font-semibold ${compact ? 'text-[9px]' : 'text-[9px] lg:text-[11px]'}`}
        style={{ color: theme.mutedTextColor }}
      >
        {label}
      </span>
    </span>
  );

  return (
    <div className={`flex flex-col items-center ${compact ? 'gap-2.5' : 'gap-3 lg:gap-4'}`}>
      {!compact && (
        <span
          className="text-[19px] font-bold tabular-nums lg:text-[24px]"
          style={{ color: theme.mutedTextColor }}
        >
          {stats.position} / {Math.max(stats.total, 1)}
        </span>
      )}
      <div className={`flex w-full items-center ${compact ? 'gap-3' : 'gap-3.5 lg:gap-5'}`}>
        {counter(stats.learning, t('study.learning'))}
        <span
          role="progressbar"
          aria-label={t('study.roundProgress')}
          aria-valuemin={0}
          aria-valuemax={stats.total}
          aria-valuenow={stats.answered}
          className="h-3 flex-1 overflow-hidden rounded-full"
          style={{ background: theme.softAccent }}
        >
          <span
            className="block h-full rounded-full transition-[width] duration-200"
            style={{ width: `${Math.round(stats.progress * 100)}%`, background: theme.accent }}
          />
        </span>
        {counter(stats.known, t('study.knownShort'))}
      </div>
    </div>
  );
};
