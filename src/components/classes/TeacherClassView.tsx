/* A class as its teacher sees it: how to invite students, the work set and
   who has done it, who is in the class, and changing or deleting it. What
   each student practised overall comes with the teacher's dashboard. */
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PencilSimple, Trash } from '@phosphor-icons/react';

import { TeacherAssignments } from '@/components/assignments/TeacherAssignments';
import { ClassFormDialog } from '@/components/classes/ClassFormDialog';
import { ClassRoster } from '@/components/classes/ClassRoster';
import { InviteCard } from '@/components/classes/InviteCard';
import { BackLink } from '@/components/shell/BackLink';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import { PageHeader } from '@/components/shell/PageHeader';
import {
  useClassMembers,
  useDeleteClass,
  useRemoveStudent,
  useReplaceClassCode,
  useTeachingClasses,
  useUpdateClass,
} from '@/hooks/useClasses';
import type { ClassInfo } from '@/lib/classes/model';

const headerButton =
  'flex h-11 items-center gap-2 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 text-[15px] font-semibold transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none';

export const TeacherClassView = ({ cls }: { cls: ClassInfo }) => {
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
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              disabled={!otherClassIds}
              className={`${headerButton} text-(--color-cs-red)`}
            >
              <Trash size={18} weight="bold" aria-hidden />
              {t('classes.delete')}
            </button>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="lg:order-2">
          <InviteCard
            classTitle={cls.name}
            code={cls.code}
            isReplacing={replaceCode.isPending}
            replaceFailed={replaceCode.isError}
            onReplaceCode={() => replaceCode.mutate(cls)}
          />
        </div>
        <div className="flex flex-col gap-6 lg:order-1">
          <TeacherAssignments classId={cls.id} members={members.data} />
          <ClassRoster
            members={members.data}
            isError={members.isError}
            onRetry={() => void members.refetch()}
            removingUid={removeStudent.isPending ? (removeStudent.variables?.studentUid ?? null) : null}
            removeFailed={removeStudent.isError}
            onRemove={(member) => {
              if (!otherClassIds) return;
              removeStudent.mutate({ cls, studentUid: member.uid, otherClassIds });
            }}
          />
        </div>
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
