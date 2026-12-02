/* One skill on an exam page — the same tile in both views: the skill's
   colour and icon, its format in the variant on view, how many of this
   view's items are done, the last score, and Continue. */
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import type { Progress } from '@/lib/exams/overview';
import { SKILLS, skillFormat, skillThemeVars } from '@/lib/exams/skills';
import type { ExamSkill, ExamVariant } from '@/lib/exams/types';

import { useDuration } from './useDuration';
import { SkillBar } from './SkillBar';
import { CARD } from './ui';

interface SkillTileProps {
  skill: ExamSkill;
  variant: ExamVariant;
  progress: Progress;
  /** The last score as printed, or null for "—". */
  last: string | null;
  lastLabel: string;
  /** Own view with no tests for the skill: offer to create one instead. */
  empty?: { onCreate: () => void };
  onContinue: () => void;
}

export const SkillTile = ({ skill, variant, progress, last, lastLabel, empty, onContinue }: SkillTileProps) => {
  const { t } = useTranslation();
  const duration = useDuration();
  const config = SKILLS[skill];
  const format = skillFormat(variant, skill);
  const facts = format
    ? [
        duration(format.minutes),
        format.questions > 0 ? t('exams.items', { count: format.questions }) : t('exams.tasks', { count: format.tasks }),
      ]
    : [];

  return (
    <article className={`${CARD} flex flex-col gap-4`} style={skillThemeVars(skill)}>
      <header className="flex items-center gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-full bg-(--skill-accent-soft)">
          <Icon name={config.icon} className="size-6 text-(--skill-accent)" />
        </div>
        <div className="flex min-w-0 flex-col">
          <h3 className="text-[18px] font-bold text-(--color-primary-blue-dark)">{t(config.labelKey)}</h3>
          {facts.length > 0 && (
            <span className="text-[13px] font-semibold text-(--color-muted-text)">{facts.join(' · ')}</span>
          )}
        </div>
      </header>

      {empty ? (
        <p className="text-[14px] font-semibold text-(--color-muted-text)">{t('exams.page.noTestsYet')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3 text-[13px] font-semibold text-(--color-muted-text)">
            <span>{t('exams.page.progress', { done: progress.done, total: progress.total })}</span>
            <span>
              {lastLabel}{' '}
              <span className="text-[16px] font-bold tabular-nums text-(--skill-accent-text)">{last ?? '—'}</span>
            </span>
          </div>
          <SkillBar value={progress.total === 0 ? 0 : progress.done / progress.total} />
        </div>
      )}

      <button
        type="button"
        onClick={empty ? empty.onCreate : onContinue}
        className="mt-auto inline-flex h-11 items-center justify-center gap-2 self-start rounded-full bg-(--skill-accent-soft) px-6 text-[14px] font-bold text-(--skill-accent-text) transition-[transform,filter] hover:brightness-95 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        {empty ? (
          <>
            <Icon name="plus" className="size-4" />
            {t('exams.page.createTest')}
          </>
        ) : (
          <>
            {t('exams.page.continue')}
            <Icon name="arrow.right" className="size-4" />
          </>
        )}
      </button>
    </article>
  );
};
