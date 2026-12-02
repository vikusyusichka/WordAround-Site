/* "Recent results" on an exam page: the newest five, each with a bar for
   score / max in its skill's colour (Overall and Mixed in the exam's). "See
   all" opens the rest in place. General lists the results entered for
   official tests; Own lists own-test attempts. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import type { ResultEntry } from '@/lib/exams/overview';
import { SKILLS } from '@/lib/exams/skills';

import { SkillBar } from './SkillBar';
import { CARD, SECTION_TITLE } from './ui';

const VISIBLE = 5;

interface RecentResultsProps {
  entries: ResultEntry[];
  accent: string;
  /** Label for a row with no skill: "Overall" or "Mixed". */
  noSkillLabel: string;
  /** Label for a row with no title. */
  untitled: string;
  emptyText: string;
  isError?: boolean;
}

export const RecentResults = ({ entries, accent, noSkillLabel, untitled, emptyText, isError }: RecentResultsProps) => {
  const { t, i18n } = useTranslation();
  const [all, setAll] = useState(false);
  const shown = all ? entries : entries.slice(0, VISIBLE);
  const date = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' });

  return (
    <section className={`${CARD} flex flex-col gap-3`} aria-labelledby="recent-results">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Icon name="chart.line.uptrend.xyaxis" className="size-5 text-(--color-primary-blue)" />
          <h2 id="recent-results" className={SECTION_TITLE}>
            {t('exams.page.recent.title')}
          </h2>
        </div>
        {entries.length > VISIBLE && (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            aria-expanded={all}
            className="rounded-full px-3 py-1.5 text-[14px] font-bold text-(--color-primary-blue) hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {all ? t('exams.page.recent.showLess') : t('exams.page.recent.seeAll')}
          </button>
        )}
      </div>

      {isError ? (
        <p className="text-[14px] font-medium text-(--color-muted-text)">{t('exams.history.unavailable')}</p>
      ) : entries.length === 0 ? (
        <p className="text-[14px] font-medium text-(--color-muted-text)">{emptyText}</p>
      ) : (
        <ul className="flex flex-col">
          {shown.map((entry) => {
            const color = entry.skill ? SKILLS[entry.skill].color : accent;
            const textColor = entry.skill ? SKILLS[entry.skill].textColor : accent;
            const what = entry.skill ? t(SKILLS[entry.skill].labelKey) : noSkillLabel;
            return (
              <li
                key={entry.key}
                className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1.5 border-t border-(--color-surface-border) py-3 first:border-t-0"
              >
                <span className="w-14 text-[13px] font-semibold text-(--color-muted-text)">
                  {date.format(entry.createdAt)}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[14px] font-semibold text-(--color-primary-blue-dark)">
                    {entry.title ?? untitled}
                  </span>
                  <span className="text-[12px] font-bold" style={{ color: textColor }}>
                    {what}
                  </span>
                </span>
                <span className="text-[16px] font-bold tabular-nums" style={{ color: textColor }}>
                  {entry.label}
                </span>
                <div className="col-span-3">
                  <SkillBar value={entry.max > 0 ? entry.score / entry.max : 0} color={color} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
