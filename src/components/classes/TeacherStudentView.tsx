/* One student of a class, as its teacher sees them: the class's work with
   how far they've got, then everything they practised on this website — the
   very report the student sees as My stats. Readable only while the student's
   consent lasts (see firestore.rules, isTeacherOf). */
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Info } from '@phosphor-icons/react';

import { ActivityReport } from '@/components/activity/ActivityReport';
import { StudentAssignmentCard } from '@/components/assignments/StudentAssignmentCard';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { BackLink } from '@/components/shell/BackLink';
import { PageHeader } from '@/components/shell/PageHeader';
import { useClassAssignments, useStudentsEvents } from '@/hooks/useAssignments';
import { useClassMembers } from '@/hooks/useClasses';
import type { ActivityRange } from '@/lib/activity/summary';
import { isFinished, progressByAssignment, sortForStudent } from '@/lib/assignments/model';
import type { ClassInfo, ClassMember } from '@/lib/classes/model';

const retryButton =
  'h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none';

interface TeacherStudentViewProps {
  cls: ClassInfo;
  studentUid: string;
  range: ActivityRange;
  onRangeChange: (range: ActivityRange) => void;
}

export const TeacherStudentView = ({ cls, studentUid, range, onRangeChange }: TeacherStudentViewProps) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const navigate = useNavigate();
  const members = useClassMembers(cls.id);
  const member = members.data?.find((m) => m.uid === studentUid);
  const toClass = () => void navigate({ to: '/classes/$id', params: { id: cls.id } });
  /* Error states have no page header to sit in. */
  const back = <BackLink label={cls.name} onClick={toClass} className="mb-4" />;

  if (members.isError && !members.data) {
    return (
      <>
        {back}
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
            {t('classes.roster.loadError')}
          </p>
          <button type="button" onClick={() => void members.refetch()} className={retryButton}>
            {t('stats.retry')}
          </button>
        </div>
      </>
    );
  }
  if (!members.data) {
    return (
      <>
        {back}
        <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
          {t('classes.loading')}
        </p>
      </>
    );
  }
  if (!member) {
    return (
      <>
        {back}
        <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('classes.studentPage.notMember')}</p>
      </>
    );
  }

  const name = member.name || t('classes.roster.unnamed');
  const joined = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(
    member.joinedAt,
  );

  return (
    <>
      <PageHeader back={{ label: cls.name, onClick: toClass }} title={name} subtitle={t('classes.studentPage.subtitle', { className: cls.name, date: joined })} />
      <p className="mb-6 flex items-start gap-2 rounded-2xl bg-(--color-home-nav-sel-bg) px-4 py-3 text-[14px] leading-snug font-medium text-(--color-primary-blue-dark)">
        <Info size={18} weight="bold" aria-hidden className="mt-0.5 shrink-0" />
        {t('classes.studentPage.privacyNote')}
      </p>

      <div className="flex flex-col gap-8">
        <StudentWork classId={cls.id} member={member} />

        <section aria-labelledby="student-practice" className="flex flex-col gap-4">
          <h2 id="student-practice" className="text-[20px] font-bold text-(--color-primary-blue-dark)">
            {t('classes.studentPage.practiceTitle')}
          </h2>
          <ActivityReport
            uid={member.uid}
            range={range}
            onRangeChange={onRangeChange}
            copy={{
              loading: t('classes.studentPage.loading'),
              loadError: t('classes.studentPage.loadError', { name }),
              empty: t('classes.studentPage.empty', { name }),
            }}
          />
        </section>
      </div>
    </>
  );
};

/* The class's work, as this student stands with it. */
const StudentWork = ({ classId, member }: { classId: string; member: ClassMember }) => {
  const { t } = useTranslation();
  const assignments = useClassAssignments(classId);
  const events = useStudentsEvents([member], assignments.data).get(member.uid);
  const now = Date.now();
  const items =
    assignments.data && events
      ? (() => {
          const progress = progressByAssignment(assignments.data, events, now);
          return sortForStudent(assignments.data.map((a) => ({ assignment: a, progress: progress.get(a.id)! })));
        })()
      : null;
  const done = items?.filter((i) => isFinished(i.progress.status)).length ?? 0;

  let body;
  if (assignments.isError) {
    body = (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
          {t('assignments.loadError')}
        </p>
        <button type="button" onClick={() => void assignments.refetch()} className={retryButton}>
          {t('stats.retry')}
        </button>
      </div>
    );
  } else if (assignments.data?.length === 0) {
    body = <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('classes.studentPage.noWork')}</p>;
  } else if (events === null) {
    body = <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('classes.roster.noAccess')}</p>;
  } else if (!items) {
    body = (
      <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
        {t('classes.loading')}
      </p>
    );
  } else {
    body = (
      <ul className="flex flex-col gap-3">
        {items.map(({ assignment, progress }) => (
          <StudentAssignmentCard key={assignment.id} assignment={assignment} progress={progress} readOnly />
        ))}
      </ul>
    );
  }

  return (
    <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[18px] font-bold text-(--color-primary-blue-dark)">{t('classes.studentPage.workTitle')}</h2>
        {items && items.length > 0 && (
          <span className="text-[14px] font-semibold text-(--color-text-secondary)">
            {t('classes.studentPage.workCount', { done, total: items.length })}
          </span>
        )}
      </div>
      {body}
    </SurfaceCard>
  );
};
