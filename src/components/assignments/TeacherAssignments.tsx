/* The work set in a class, on the teacher's class page: each assignment with
   how many students have done it, and — opened — where every student is. */
import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { CaretDown, Plus, Trash } from '@phosphor-icons/react';

import {
  STATUS_STYLE,
  TYPE_ICONS,
  bestResultLine,
  dueLabel,
  statusLabel,
  whatToDo,
} from '@/components/assignments/assignmentText';
import { ProgressBar } from '@/components/assignments/StudentAssignmentCard';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import { useClassAssignments, useDeleteAssignment, useStudentsEvents } from '@/hooks/useAssignments';
import {
  isFinished,
  progressByAssignment,
  sortForTeacher,
  type Assignment,
  type AssignmentProgress,
} from '@/lib/assignments/model';
import { sortMembers, type ClassMember } from '@/lib/classes/model';

interface TeacherAssignmentsProps {
  classId: string;
  members: ClassMember[] | undefined;
}

export const TeacherAssignments = ({ classId, members }: TeacherAssignmentsProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const assignments = useClassAssignments(classId);
  const eventsByStudent = useStudentsEvents(members, assignments.data);
  /* Each student's progress on all the work at once: one attempt counts for
     one assignment, so two on the same set aren't both closed by it (QA). */
  const now = Date.now();
  const progressByStudent = new Map<string, Map<string, AssignmentProgress> | null | undefined>(
    [...eventsByStudent].map(([uid, events]) => [
      uid,
      !events ? events : assignments.data ? progressByAssignment(assignments.data, events, now) : undefined,
    ]),
  );
  const deleteAssignment = useDeleteAssignment(classId);
  const [pendingDelete, setPendingDelete] = useState<Assignment | null>(null);

  return (
    <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[18px] font-bold text-(--color-primary-blue-dark)">{t('assignments.title')}</h2>
        <button
          type="button"
          onClick={() => void navigate({ to: '/classes/$id/assign', params: { id: classId } })}
          className="flex h-10 items-center gap-1.5 rounded-xl bg-(--color-primary-blue-solid) px-4 text-[14px] font-bold text-white transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Plus size={16} weight="bold" aria-hidden />
          {t('assignments.add')}
        </button>
      </div>

      {assignments.isError ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
            {t('assignments.loadError')}
          </p>
          <button
            type="button"
            onClick={() => void assignments.refetch()}
            className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {t('stats.retry')}
          </button>
        </div>
      ) : !assignments.data ? (
        <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
          {t('classes.loading')}
        </p>
      ) : assignments.data.length === 0 ? (
        <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('assignments.teacherEmpty')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {sortForTeacher(assignments.data).map((a) => (
            <AssignmentRow
              key={a.id}
              classId={classId}
              assignment={a}
              members={members}
              progressByStudent={progressByStudent}
              onDelete={() => setPendingDelete(a)}
            />
          ))}
        </ul>
      )}

      {deleteAssignment.isError && (
        <p role="alert" className="mt-3 text-[14px] font-medium text-(--color-cs-red)">
          {t('assignments.deleteError')}
        </p>
      )}

      {pendingDelete && (
        <ConfirmDialog
          title={t('assignments.deleteTitle', { name: pendingDelete.title })}
          body={t('assignments.deleteBody')}
          isBusy={deleteAssignment.isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => deleteAssignment.mutate(pendingDelete.id, { onSettled: () => setPendingDelete(null) })}
        />
      )}
    </SurfaceCard>
  );
};

const AssignmentRow = ({
  classId,
  assignment: a,
  members,
  progressByStudent,
  onDelete,
}: {
  classId: string;
  assignment: Assignment;
  members: ClassMember[] | undefined;
  progressByStudent: Map<string, Map<string, AssignmentProgress> | null | undefined>;
  onDelete: () => void;
}) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const [open, setOpen] = useState(false);
  const Icon = TYPE_ICONS[a.type];
  /* progress: undefined while loading, null when the student's practice
     can't be read (their consent is gone). */
  const roster = sortMembers(members ?? [], locale).map((m) => {
    const all = progressByStudent.get(m.uid);
    return { member: m, progress: all ? all.get(a.id) : all };
  });
  const known = roster.every((r) => r.progress !== undefined);
  const finished = roster.filter((r) => r.progress && isFinished(r.progress.status)).length;
  const panelId = `assignment-${a.id}`;

  return (
    <li className="rounded-2xl bg-(--color-surface) shadow-[0_4px_14px_rgba(20,24,40,0.05)]">
      <div className="flex items-start gap-3 px-4 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-(--color-home-nav-sel-bg) text-(--color-primary-blue)">
          <Icon size={20} weight="bold" aria-hidden />
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          <span className="text-[16px] leading-snug font-bold break-words text-(--color-primary-blue-dark)">
            {a.title || t('assignments.untitled')}
          </span>
          {/* Closed, the note's start tells apart two pieces of work on the
              same set (QA: only opening them did). Open, it shows in full. */}
          {a.note && !open && (
            <span
              data-testid="assignment-note-preview"
              className="line-clamp-1 max-w-full text-[13px] font-medium break-words text-(--color-text-secondary) italic"
            >
              {a.note.replace(/\s+/g, ' ')}
            </span>
          )}
          <span className="text-[13px] font-medium text-(--color-text-secondary)">
            {whatToDo(a, t)} · {dueLabel(a.dueAt, locale, t)}
          </span>
          <span className="mt-1.5 flex items-center gap-1.5 text-[13px] font-bold text-(--color-primary-blue)">
            {members && known
              ? t('assignments.doneBy', { done: finished, total: members.length })
              : t('classes.loading')}
            <CaretDown
              size={14}
              weight="bold"
              aria-hidden
              className={`transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label={t('assignments.deleteNamed', { name: a.title })}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) hover:text-(--color-cs-red) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          <Trash size={18} weight="bold" aria-hidden />
        </button>
      </div>

      {open && (
        <div id={panelId} className="border-t border-(--color-auth-field-border) px-4 py-3">
          {a.note && (
            <p className="mb-3 text-[14px] leading-snug font-medium whitespace-pre-line text-(--color-text-secondary)">
              {a.note}
            </p>
          )}
          {roster.length === 0 ? (
            <p className="text-[14px] font-medium text-(--color-text-secondary)">{t('assignments.noStudents')}</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {roster.map(({ member, progress }) => (
                <li key={member.uid} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <Link
                    to="/classes/$id/students/$uid"
                    params={{ id: classId, uid: member.uid }}
                    className="w-full truncate text-[14px] font-semibold text-(--color-primary-blue-dark) hover:underline focus-visible:underline focus-visible:outline-none sm:w-[180px]"
                  >
                    {member.name || t('classes.roster.unnamed')}
                  </Link>
                  {progress ? (
                    <>
                      <ProgressBar
                        done={progress.done}
                        needed={progress.needed}
                        label={t('assignments.progressOf', { name: member.name })}
                      />
                      <span
                        className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${STATUS_STYLE[progress.status]}`}
                      >
                        {statusLabel(progress.status, t)}
                        {/* The score, and for a set test how many of the cards it
                            checked — "Done · 100%" alone hid a one-question test. */}
                        {(a.minPercent !== null || progress.bestQuestions !== null) &&
                          progress.bestPercent !== null &&
                          ` · ${bestResultLine(progress, t)}`}
                      </span>
                    </>
                  ) : (
                    <span className="text-[13px] font-medium text-(--color-text-secondary)">—</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
};
