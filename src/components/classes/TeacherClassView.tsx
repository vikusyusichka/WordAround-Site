/* A class as its teacher sees it: the work set and who has done it, how to
   invite students, what every student practised in a period (each one opens
   to their full stats), and changing or deleting the class. */
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PencilSimple, Trash } from '@phosphor-icons/react';

import { TeacherAssignments } from '@/components/assignments/TeacherAssignments';
import { ClassFormDialog } from '@/components/classes/ClassFormDialog';
import { ClassRoster, type StudentStats } from '@/components/classes/ClassRoster';
import { InviteCard } from '@/components/classes/InviteCard';
import { MoreMenu } from '@/components/primitives/MoreMenu';
import { BackLink } from '@/components/shell/BackLink';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import { PageHeader } from '@/components/shell/PageHeader';
import { useStudentsActivity } from '@/hooks/useActivity';
import { useClassAssignments, useStudentsEvents } from '@/hooks/useAssignments';
import {
  useClassMembers,
  useDeleteClass,
  useRemoveStudent,
  useReplaceClassCode,
  useTeachingClasses,
  useUpdateClass,
} from '@/hooks/useClasses';
import { rangeBounds, type ActivityRange } from '@/lib/activity/summary';
import { assignmentTally } from '@/lib/assignments/model';
import type { ClassInfo } from '@/lib/classes/model';

const headerButton =
  'flex h-11 items-center gap-2 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 text-[15px] font-semibold transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none';

interface TeacherClassViewProps {
  cls: ClassInfo;
  range: ActivityRange;
  onRangeChange: (range: ActivityRange) => void;
}

export const TeacherClassView = ({ cls, range, onRangeChange }: TeacherClassViewProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const teaching = useTeachingClasses();
  const members = useClassMembers(cls.id);
  const updateClass = useUpdateClass();
  const replaceCode = useReplaceClassCode();
  const removeStudent = useRemoveStudent();
  const deleteClass = useDeleteClass();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  /* Each student's period, and how much of the class's work they've done.
     TeacherAssignments reads the same queries; they're shared, not repeated. */
  const uids = (members.data ?? []).map((m) => m.uid);
  const activity = useStudentsActivity(uids, rangeBounds(range));
  const assignments = useClassAssignments(cls.id);
  const assignedEvents = useStudentsEvents(members.data, assignments.data);
  const now = Date.now();
  const stats = new Map<string, StudentStats>(
    uids.map((uid) => {
      const events = assignedEvents.get(uid);
      return [
        uid,
        {
          activity: activity.get(uid),
          work: assignments.data && events ? assignmentTally(assignments.data, events, now) : events === null ? null : undefined,
        },
      ];
    }),
  );

  /* A student may be in another of this teacher's classes too; removing them
     from this one must not withdraw what they share with the teacher there.
     So removing waits until the teacher's classes are known. */
  const otherClassIds = teaching.data?.filter((c) => c.id !== cls.id).map((c) => c.id);

  return (
    <>
      <BackLink label={t('classes.title')} onClick={() => void navigate({ to: '/classes' })} className="mb-4" />
      <PageHeader
        title={cls.name}
        subtitle={t('classes.teacherLine', { name: cls.teacherName || t('classes.unnamedTeacher') })}
        actions={
          <>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className={`${headerButton} text-(--color-primary-blue)`}
            >
              <PencilSimple size={18} weight="bold" aria-hidden />
              {t('classes.edit')}
            </button>
            {/* Deleting the class is rare and cannot be undone, so it sits
                behind "⋯" rather than beside Edit (QA). */}
            <MoreMenu
              label={t('classes.moreActions')}
              align="start"
              items={
                otherClassIds
                  ? [{ label: t('classes.delete'), icon: Trash, destructive: true, onSelect: () => setConfirmingDelete(true) }]
                  : []
              }
            />
          </>
        }
      />

      <div className="flex flex-col gap-6">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          {/* Work first on a phone, where the columns stack: setting work is
              the everyday task, the invite a one-off (QA). */}
          <div className="lg:order-1">
            <TeacherAssignments classId={cls.id} members={members.data} />
          </div>
          <div className="lg:order-2">
            <InviteCard
              classTitle={cls.name}
              code={cls.code}
              isReplacing={replaceCode.isPending}
              replaceFailed={replaceCode.isError}
              onReplaceCode={() => replaceCode.mutate(cls)}
            />
          </div>
        </div>
        <ClassRoster
          classId={cls.id}
          members={members.data}
          isError={members.isError}
          onRetry={() => void members.refetch()}
          range={range}
          onRangeChange={onRangeChange}
          stats={stats}
          showWork={(assignments.data?.length ?? 0) > 0}
          removingUid={removeStudent.isPending ? (removeStudent.variables?.studentUid ?? null) : null}
          removeFailed={removeStudent.isError}
          onRemove={(member) => {
            if (!otherClassIds) return;
            removeStudent.mutate({ cls, studentUid: member.uid, otherClassIds });
          }}
        />
      </div>

      {editing && (
        <ClassFormDialog
          title={t('classes.form.editTitle')}
          submitLabel={t('common.save')}
          initialName={cls.name}
          initialTeacherName={cls.teacherName}
          isBusy={updateClass.isPending}
          errorKey={updateClass.isError ? 'classes.form.saveError' : null}
          onCancel={() => {
            setEditing(false);
            updateClass.reset();
          }}
          onSubmit={(values) =>
            updateClass.mutate({ cls, ...values }, { onSuccess: () => setEditing(false) })
          }
        />
      )}

      {confirmingDelete && otherClassIds && (
        <ConfirmDialog
          title={t('classes.deleteTitle', { name: cls.name })}
          body={deleteClass.isError ? t('classes.deleteError') : t('classes.deleteBody')}
          confirmLabel={t('classes.delete')}
          isBusy={deleteClass.isPending}
          onCancel={() => {
            setConfirmingDelete(false);
            deleteClass.reset();
          }}
          onConfirm={() =>
            deleteClass.mutate(
              { cls, otherClassIds },
              { onSuccess: () => void navigate({ to: '/classes', replace: true }) },
            )
          }
        />
      )}
    </>
  );
};
