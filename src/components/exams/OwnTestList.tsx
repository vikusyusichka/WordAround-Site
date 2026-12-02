/* Own view: the learner's own tests as a numbered list — the title opens the
   test's page, Continue starts it, the chip and score show how the newest
   attempt went. */
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { percentColor } from '@/components/customTests/display';
import { Icon } from '@/components/primitives/Icon';
import type { CustomTestAttempt } from '@/lib/customTests/customTestStorage';
import { questionCount, type CustomTest } from '@/lib/customTests/model';

import { StatusChip } from './StatusChip';
import { CARD } from './ui';

interface OwnTestListProps {
  tests: CustomTest[];
  latest: Map<string, CustomTestAttempt>;
}

export const OwnTestList = ({ tests, latest }: OwnTestListProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <ol className="flex flex-col gap-3">
      {tests.map((test, index) => {
        const attempt = latest.get(test.id);
        const facts = [
          test.description || null,
          t('exams.custom.summary', { sections: test.sections.length, questions: questionCount(test) }),
          test.timeLimitMinutes !== null ? t('exams.duration.minutes', { m: test.timeLimitMinutes }) : null,
        ].filter((fact): fact is string => fact !== null);
        return (
          <li key={test.id} className={`${CARD} flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5`}>
            <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4">
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-full bg-(--skill-accent-soft) text-[15px] font-bold tabular-nums text-(--skill-accent-text)"
              >
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link
                    to="/exams/custom/$testId"
                    params={{ testId: test.id }}
                    className="text-[16px] font-bold break-words text-(--color-primary-blue-dark) underline-offset-2 hover:underline"
                  >
                    <span className="sr-only">{index + 1}. </span>
                    {test.title}
                  </Link>
                  <StatusChip status={attempt ? 'done' : 'notStarted'} />
                </div>
                <p className="line-clamp-1 text-[13px] font-medium text-(--color-text-secondary)">{facts.join(' · ')}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 sm:pl-0 pl-12">
              <span className="text-[13px] font-semibold text-(--color-muted-text)">
                {t('exams.page.lastScore')}{' '}
                <span
                  className="text-[16px] font-bold tabular-nums"
                  style={{ color: attempt ? percentColor(attempt.percent) : undefined }}
                >
                  {attempt ? `${attempt.percent}%` : '—'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void navigate({ to: '/exams/custom/$testId/take', params: { testId: test.id } })}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-(--skill-accent-soft) px-4 text-[13px] font-bold text-(--skill-accent-text) transition-[filter] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
              >
                {t('exams.page.continue')}
                <Icon name="arrow.right" className="size-3.5" />
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
};
