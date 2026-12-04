/* A class as a student in it sees it: whose class it is, the work set in it,
   what the teacher sees of them, and leaving.

   Also the page for a class that isn't there for the student any more
   (deleted, or they were removed): it says so and lets them clear it from
   their list. */
import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SignOut } from '@phosphor-icons/react';

import { StudentClassAssignments } from '@/components/assignments/StudentClassAssignments';
import { ConsentDetails } from '@/components/classes/ConsentDetails';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { BackLink } from '@/components/shell/BackLink';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import { PageHeader } from '@/components/shell/PageHeader';
import { classKeys, useLeaveClass } from '@/hooks/useClasses';
import { useUid } from '@/hooks/useUid';
import { refreshMembershipNames } from '@/lib/classes/classService';
import type { ClassInfo, ClassMembership } from '@/lib/classes/model';

interface StudentClassViewProps {
  cls: ClassInfo;
  membership: ClassMembership;
  memberships: ClassMembership[];
}

const leaveButton =
  'flex h-11 w-fit items-center gap-2 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 text-[15px] font-semibold text-(--color-cs-red) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none';

export const StudentClassView = ({ cls, membership, memberships }: StudentClassViewProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const uid = useUid();
  const qc = useQueryClient();
  const leave = useLeaveClass();
  const [confirming, setConfirming] = useState(false);
  const teacherName = cls.teacherName || t('classes.unnamedTeacher');

  /* The student's list shows the names copied when they joined; once the
     teacher renames the class, bring the copy up to date. Quietly: the list
     is only a little out of date if it fails. */
  const stale = membership.className !== cls.name || membership.teacherName !== cls.teacherName;
  useEffect(() => {
    if (!stale || !uid) return;
    refreshMembershipNames(uid, cls)
      .then(() => qc.invalidateQueries({ queryKey: classKeys.memberships(uid) }))
      .catch(() => {});
  }, [stale, uid, cls, qc]);

  return (
    <>
      <BackLink label={t('classes.title')} onClick={() => void navigate({ to: '/classes' })} className="mb-4" />
      <PageHeader title={cls.name} subtitle={t('classes.teacherLine', { name: teacherName })} />

      <div className="flex max-w-2xl flex-col gap-6">
        <StudentClassAssignments classId={cls.id} />

        <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
          <h2 className="mb-4 text-[18px] font-bold text-(--color-primary-blue-dark)">
            {t('classes.student.privacyTitle')}
          </h2>
          <ConsentDetails teacherName={cls.teacherName} joined />
        </SurfaceCard>

        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => setConfirming(true)} className={leaveButton}>
            <SignOut size={18} weight="bold" aria-hidden />
            {t('classes.student.leave')}
          </button>
          {leave.isError && (
            <p role="alert" className="text-[14px] font-medium text-(--color-cs-red)">
              {t('classes.student.leaveError')}
            </p>
          )}
        </div>
      </div>

      {confirming && (
        <ConfirmDialog
          title={t('classes.student.leaveTitle', { name: cls.name })}
          body={t('classes.student.leaveBody', { name: teacherName })}
          confirmLabel={t('classes.student.leave')}
          isBusy={leave.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() =>
            leave.mutate(
              { membership, memberships },
              {
                onSuccess: () => void navigate({ to: '/classes', replace: true }),
                onSettled: () => setConfirming(false),
              },
            )
          }
        />
      )}
    </>
  );
};

/** A class the reader can't open: gone, never theirs, or they were removed. */
export const UnavailableClassView = ({
  membership,
  memberships,
}: {
  membership: ClassMembership | undefined;
  memberships: ClassMembership[];
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const leave = useLeaveClass();

  return (
    <>
      <BackLink label={t('classes.title')} onClick={() => void navigate({ to: '/classes' })} className="mb-4" />
      <SurfaceCard as="section" className="max-w-2xl px-5 py-6 lg:px-6">
        <h1 className="mb-2 text-[22px] font-bold text-(--color-primary-blue-dark)">
          {membership?.className || t('classes.unavailable.title')}
        </h1>
        <p className="mb-5 text-[15px] font-medium text-(--color-text-secondary)">
          {membership ? t('classes.unavailable.removedBody') : t('classes.unavailable.body')}
        </p>
        {membership && (
          <button
            type="button"
            disabled={leave.isPending}
            onClick={() =>
              leave.mutate(
                { membership, memberships },
                { onSuccess: () => void navigate({ to: '/classes', replace: true }) },
              )
            }
            className="h-11 rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[15px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {t('classes.unavailable.removeFromList')}
          </button>
        )}
        {leave.isError && (
          <p role="alert" className="mt-3 text-[14px] font-medium text-(--color-cs-red)">
            {t('classes.student.leaveError')}
          </p>
        )}
      </SurfaceCard>
    </>
  );
};
