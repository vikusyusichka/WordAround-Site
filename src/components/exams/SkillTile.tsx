/* One skill on an exam page — the same tile in both views: the skill's
   colour and icon, its format in the variant on view, how many of this
   view's items are done, the last score, and Continue.

   With nothing to practise for the skill there is no Continue — it led to an
   empty page (QA) — just a line saying so. On a phone the tile is compact:
   Continue is the arrow beside the skill's name rather than a button row of
   its own. */
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import type { Progress } from '@/lib/exams/overview';
import { SKILLS, skillFormat, skillThemeVars } from '@/lib/exams/skills';
import type { ExamSkill, ExamVariant } from '@/lib/exams/types';

import { useDuration } from './useDuration';
import { SkillBar } from './SkillBar';
import { CARD } from './ui';

/** Where WordAround practises each skill. */
const PRACTICE_ROUTE = {
  reading: '/practice/reading',
  listening: '/practice/listening',
  writing: '/practice/writing',
  speaking: '/practice/speaking',
} as const satisfies Record<ExamSkill, string>;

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
  const noMaterial = !empty && progress.total === 0;
  const canContinue = !empty && !noMaterial;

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
        {canContinue && (
          <button
            type="button"
            onClick={onContinue}
            aria-label={`${t('exams.page.continue')}: ${t(config.labelKey)}`}
            className="ml-auto grid size-11 shrink-0 place-items-center rounded-full bg-(--skill-accent-soft) text-(--skill-accent-text) active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none sm:hidden"
          >
            <Icon name="arrow.right" className="size-5" />
          </button>
        )}
      </header>

      {empty ? (
        <p className="text-[14px] font-semibold text-(--color-muted-text)">{t('exams.page.noTestsYet')}</p>
      ) : noMaterial ? (
        /* Nothing official to do yet (DELE: the Cervantes models are
           offline): a way to practise the skill meanwhile, so the candidate
           isn't left with nowhere to start (QA). */
        <div className="flex flex-col items-start gap-2.5">
          <p className="text-[14px] font-semibold text-(--color-muted-text)">{t('exams.page.noMaterial')}</p>
          <Link
            to={PRACTICE_ROUTE[skill]}
            className="flex min-h-10 items-center gap-1.5 rounded-xl bg-(--skill-accent-soft) px-4 py-2 text-left text-[14px] leading-snug font-bold text-(--skill-accent-text) active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {/* Said plainly: this is the app's everyday practice of the
                skill, not a task in the exam's format (QA). */}
            {t('exams.page.generalPractice')}
            <Icon name="arrow.right" className="size-4" />
          </Link>
        </div>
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

      {(empty || canContinue) && (
      <button
        type="button"
        onClick={empty ? empty.onCreate : onContinue}
        className={`mt-auto h-11 ${empty ? 'inline-flex' : 'hidden sm:inline-flex'} items-center justify-center gap-2 self-start rounded-full bg-(--skill-accent-soft) px-6 text-[14px] font-bold text-(--skill-accent-text) transition-[transform,filter] hover:brightness-95 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none`}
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
      )}
    </article>
  );
};
