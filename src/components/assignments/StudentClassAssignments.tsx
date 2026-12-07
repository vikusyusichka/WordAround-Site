/* The work set in one class, on that class's page for a student: what is
   still to do first, soonest due first, and the finished work folded away
   under one row (QA: on a phone finished cards pushed the next deadline
   down). */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { isFinished } from '@/lib/assignments/model';
import { StudentAssignmentCard } from '@/components/assignments/StudentAssignmentCard';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { useMyClassAssignments } from '@/hooks/useAssignments';

export const StudentClassAssignments = ({ classId }: { classId: string }) => {
  const { t } = useTranslation();
  const { items, isError, refetch } = useMyClassAssignments(classId);
  const [showFinished, setShowFinished] = useState(false);
  const open = items?.filter(({ progress }) => !isFinished(progress.status)) ?? [];
  const finished = items?.filter(({ progress }) => isFinished(progress.status)) ?? [];

  return (
    <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
      <h2 className="mb-4 text-[18px] font-bold text-(--color-primary-blue-dark)">{t('assignments.title')}</h2>
      {isError && !items ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
            {t('assignments.loadError')}
          </p>
          <button
            type="button"
            onClick={refetch}
            className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {t('stats.retry')}
          </button>
        </div>
      ) : !items ? (
        <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
          {t('classes.loading')}
        </p>
      ) : items.length === 0 ? (
        <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('assignments.studentEmpty')}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {open.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {open.map(({ assignment, progress }) => (
                <StudentAssignmentCard key={assignment.id} assignment={assignment} progress={progress} />
              ))}
            </ul>
          ) : (
            <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('assignments.allDone')}</p>
          )}
          {finished.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowFinished((v) => !v)}
                aria-expanded={showFinished}
                className="flex min-h-11 items-center justify-between gap-3 rounded-xl text-left text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
              >
                {t('assignments.finishedGroup', { n: finished.length })}
                <Icon
                  name="chevron.down"
                  className={`size-4 shrink-0 transition-transform ${showFinished ? 'rotate-180' : ''}`}
                />
              </button>
              {showFinished && (
                <ul className="flex flex-col gap-3">
                  {finished.map(({ assignment, progress }) => (
                    <StudentAssignmentCard key={assignment.id} assignment={assignment} progress={progress} />
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </SurfaceCard>
  );
};
