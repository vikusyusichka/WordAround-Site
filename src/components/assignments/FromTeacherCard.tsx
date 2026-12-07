/* "From your teacher" on Home: the unfinished work across all the student's
   classes, soonest due first, plus what was finished in the last few days so
   ticking something off is visible. Nothing at all for someone in no class,
   or with nothing set. */
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { StudentAssignmentCard } from '@/components/assignments/StudentAssignmentCard';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { useMyAssignments } from '@/hooks/useAssignments';
import { isFinished } from '@/lib/assignments/model';

const DAY_MS = 24 * 3600 * 1000;
/** How long past its due date work stays on Home: finished, then not. The
    class page keeps all of it. */
const KEEP_FINISHED_MS = 3 * DAY_MS;
const KEEP_OVERDUE_MS = 14 * DAY_MS;
const MAX_SHOWN = 4;

export const FromTeacherCard = () => {
  const { t } = useTranslation();
  const { items } = useMyAssignments();
  const now = Date.now();
  const shown = (items ?? []).filter(
    ({ assignment, progress }) =>
      assignment.dueAt > now - (isFinished(progress.status) ? KEEP_FINISHED_MS : KEEP_OVERDUE_MS),
  );
  if (shown.length === 0) return null;

  return (
    <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-[18px] font-bold text-(--color-primary-blue-dark)">{t('assignments.fromTeacher')}</h2>
        <Link
          to="/classes"
          className="shrink-0 text-[14px] font-bold text-(--color-primary-blue) hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {t('assignments.allClasses')}
        </Link>
      </div>
      {/* On a phone only the nearest piece of work (the list is unfinished
          first, soonest due first), so it sits above the fold instead of a
          stack of cards pushing everything else down; "All classes" has the
          rest. */}
      <ul className="grid gap-3 xl:grid-cols-2 max-lg:[&>li:nth-child(n+2)]:hidden">
        {shown.slice(0, MAX_SHOWN).map(({ assignment, progress, className }) => (
          <StudentAssignmentCard
            key={`${assignment.classId}/${assignment.id}`}
            assignment={assignment}
            progress={progress}
            classLine={className}
          />
        ))}
      </ul>
    </SurfaceCard>
  );
};
