/* "What do you want to do today?" — the learner picks one skill and a target,
   and that becomes the goal the matching progress card counts against for the
   rest of the day. Reset at midnight by design (see lib/dailyGoal).

   On a phone the card is a square beside the streak, so it sizes itself by
   its own width (a container query), not the screen's: below 15rem inside it
   drops the explanation, shows the four skills as icons, and puts the amounts
   in a row of three. Wider, it is the full card with words. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import {
  GOAL_OPTIONS,
  readTodayGoal,
  setTodayGoal,
  type DailyGoal,
} from '@/lib/dailyGoal';
import type { DailyPracticeSkill } from '@/lib/dailyPracticeStats';
import { CATEGORY_ICON } from '@/lib/homeTypes';

const SKILLS: DailyPracticeSkill[] = ['speaking', 'listening', 'reading', 'writing'];

const SKILL_LABEL: Record<DailyPracticeSkill, string> = {
  speaking: 'nav.speaking',
  listening: 'nav.listening',
  reading: 'nav.reading',
  writing: 'nav.writing',
};

const unitKey = (skill: DailyPracticeSkill) => (skill === 'writing' ? 'units.words' : 'units.min');

interface DailyGoalCardProps {
  /** Lets the parent re-read the progress cards once the goal changes. */
  onChange?: () => void;
  /** Sizing from the page, e.g. the square on a phone. */
  className?: string;
}

export const DailyGoalCard = ({ onChange, className = '' }: DailyGoalCardProps) => {
  const { t } = useTranslation();
  const [goal, setGoal] = useState<DailyGoal | null>(() => readTodayGoal());
  /* Picking a skill shows its targets before anything is committed. */
  const [pending, setPending] = useState<DailyPracticeSkill | null>(null);
  /* Change opens the picker over the goal without touching it: the goal is
     only replaced once a new skill and amount are chosen. It used to be
     cleared on Change, so cancelling left no goal at all (QA). */
  const [editing, setEditing] = useState(false);
  const picking = goal === null || editing;

  const commit = (next: DailyGoal) => {
    setTodayGoal(next);
    setGoal(next);
    setPending(null);
    setEditing(false);
    onChange?.();
  };

  const startChange = () => {
    setPending(null);
    setEditing(true);
  };

  const cancelChange = () => {
    setPending(null);
    setEditing(false);
  };

  const headerButton = (extra: string) =>
    goal !== null && (
      <button
        type="button"
        onClick={editing ? cancelChange : startChange}
        className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold text-(--color-primary-blue) transition-colors hover:bg-(--color-home-nav-sel-bg) focus-visible:outline-none md:text-[14px] ${extra}`}
      >
        {editing ? t('common.cancel') : t('home.dailyGoal.change')}
      </button>
    );

  return (
    <section
      className={`@container flex w-full min-w-0 flex-col gap-2.5 rounded-[22px] border border-(--color-surface-border) bg-(--color-surface-card) p-3.5 shadow-[0_6px_10px_var(--shadow-color-card)] sm:gap-4 sm:p-5 md:rounded-[30px] md:p-6 ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-[17px] leading-tight font-bold text-(--color-primary-blue-dark) @max-[15rem]:text-[15px] md:text-[21px]">
            {/* In a square, once a skill is picked, the title asks for the
                second step. With only "← Reading" and three buttons there, a
                picked skill read as a chosen goal, and a reload "lost" it
                (QA) — nothing is saved until an amount is chosen. */}
            {pending ? (
              <>
                <span className="@max-[15rem]:hidden">{t('home.dailyGoal.title')}</span>
                <span className="hidden @max-[15rem]:inline">{t('home.dailyGoal.howMuch')}</span>
              </>
            ) : (
              t('home.dailyGoal.title')
            )}
          </h2>
          <p className="text-[14px] font-medium text-(--color-text-secondary) @max-[15rem]:hidden md:text-[15px]">
            {picking ? t('home.dailyGoal.body') : t('home.dailyGoal.chosenBody')}
          </p>
        </div>

        {/* Beside the title when there is room; under the goal in a square. */}
        {headerButton('@max-[15rem]:hidden')}
      </div>

      {goal && !editing ? (
        <>
          <ChosenGoal goal={goal} />
          {headerButton('hidden self-start -ml-3 -mt-1 @max-[15rem]:block @max-[15rem]:py-1 @max-[15rem]:leading-tight')}
        </>
      ) : (
        <div className="flex flex-col gap-3">
          {/* In a square the amounts take the skills' place while one is picked. */}
          <div
            className={`grid grid-cols-2 gap-2.5 @max-[15rem]:gap-2 @xl:grid-cols-4 ${
              pending ? '@max-[15rem]:hidden' : ''
            }`}
          >
            {SKILLS.map((skill) => {
              const isOpen = pending === skill;
              return (
                <button
                  key={skill}
                  type="button"
                  onClick={() => setPending(skill)}
                  aria-pressed={isOpen}
                  title={t(SKILL_LABEL[skill])}
                  className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-[14px] font-semibold transition-colors focus-visible:outline-none @max-[15rem]:justify-center @max-[15rem]:px-0 @max-[15rem]:py-2 ${
                    isOpen
                      ? 'border-(--color-primary-blue) bg-(--color-home-nav-sel-bg) text-(--color-primary-blue)'
                      : 'border-(--color-auth-field-border) bg-(--color-cs-field) text-(--color-cs-text-muted) hover:bg-(--color-hover-wash)'
                  }`}
                >
                  <Icon name={CATEGORY_ICON[skill]} className="size-[18px] shrink-0 @max-[15rem]:size-5" />
                  <span className="truncate @max-[15rem]:sr-only">{t(SKILL_LABEL[skill])}</span>
                </button>
              );
            })}
          </div>

          {/* In a square, where the header's Cancel is hidden: back to the
              goal there was, until an amount is picked. */}
          {editing && !pending && headerButton('hidden self-start -ml-3 -mt-1 @max-[15rem]:block @max-[15rem]:py-1 @max-[15rem]:leading-tight')}

          {pending && (
            <div className="flex flex-col gap-2">
              {/* Only in a square, where the skills are hidden: which one was
                  picked, and the way back to the four. */}
              <button
                type="button"
                /* While changing a goal, this Cancel keeps the goal there was. */
                onClick={editing ? cancelChange : () => setPending(null)}
                className="hidden max-w-full items-center gap-1.5 self-start rounded-full py-1 pr-2 text-[13px] font-semibold text-(--color-primary-blue) focus-visible:outline-none @max-[15rem]:flex"
              >
                <Icon name="arrow.left" className="size-4 shrink-0" />
                <Icon name={CATEGORY_ICON[pending]} className="size-4 shrink-0" />
                <span className="sr-only">{t('common.cancel')}: </span>
                <span className="truncate">{t(SKILL_LABEL[pending])}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2 @max-[15rem]:grid @max-[15rem]:grid-cols-3 @max-[15rem]:gap-1.5">
                <span className="text-[14px] font-semibold text-(--color-text-secondary) @max-[15rem]:hidden">
                  {t('home.dailyGoal.howMuch')}
                </span>
                {GOAL_OPTIONS[pending].map((target) => (
                  <button
                    key={target}
                    type="button"
                    onClick={() => commit({ skill: pending, target })}
                    className="rounded-full bg-(--color-primary-blue-solid) px-4 py-2 text-[14px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:outline-none @max-[15rem]:flex @max-[15rem]:flex-col @max-[15rem]:items-center @max-[15rem]:rounded-2xl @max-[15rem]:px-0 @max-[15rem]:py-1.5 @max-[15rem]:leading-tight"
                  >
                    {target}{' '}
                    <span className="@max-[15rem]:text-[10px] @max-[15rem]:font-medium">
                      {t(unitKey(pending))}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

const ChosenGoal = ({ goal }: { goal: DailyGoal }) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-(--color-home-nav-sel-bg) px-4 py-3 @max-[15rem]:gap-2 @max-[15rem]:px-2.5 @max-[15rem]:py-2">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-(--color-cs-field) @max-[15rem]:size-8">
        <Icon
          name={CATEGORY_ICON[goal.skill]}
          className="size-[18px] text-(--color-primary-blue) @max-[15rem]:size-4"
        />
      </span>
      {/* One line when there is room; skill over amount in a square. */}
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-[15px] font-bold text-(--color-primary-blue-dark) @max-[15rem]:flex-col @max-[15rem]:gap-0 @max-[15rem]:text-[13px] @max-[15rem]:leading-tight md:text-[17px]">
        <span className="max-w-full truncate">{t(SKILL_LABEL[goal.skill])}</span>
        <span aria-hidden className="@max-[15rem]:hidden">
          ·
        </span>
        <span className="whitespace-nowrap @max-[15rem]:text-[16px]">
          {goal.target} {t(unitKey(goal.skill))}
        </span>
      </span>
    </div>
  );
};
