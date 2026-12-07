/* One piece of work as the student sees it: what to do, how far they've
   got, when it's due, and a way straight into it. The teacher sees the same
   card for one student, without the way in. */
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight } from '@phosphor-icons/react';

import {
  STATUS_STYLE,
  TYPE_ICONS,
  bestResultLine,
  dueLabel,
  statusLabel,
  whatToDo,
} from '@/components/assignments/assignmentText';
import { isFinished, startLink, type Assignment, type AssignmentProgress } from '@/lib/assignments/model';

interface StudentAssignmentCardProps {
  assignment: Assignment;
  progress: AssignmentProgress;
  /** The class it's from, where several classes are listed together. */
  classLine?: string;
  /** No Start button: the teacher looking at a student's work. */
  readOnly?: boolean;
}

export const ProgressBar = ({ done, needed, label }: { done: number; needed: number; label: string }) => (
  <span className="flex min-w-[120px] flex-1 items-center gap-2.5">
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={needed}
      aria-valuenow={done}
      className="block h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-(--color-home-nav-sel-bg)"
    >
      <span
        className="block h-full rounded-full bg-(--color-primary-blue-solid) transition-[width]"
        style={{ width: `${needed > 0 ? Math.round((done / needed) * 100) : 0}%` }}
      />
    </span>
    <span className="shrink-0 text-[14px] font-bold text-(--color-primary-blue-dark) tabular-nums">
      {done}/{needed}
    </span>
  </span>
);

export const StudentAssignmentCard = ({ assignment: a, progress, classLine, readOnly = false }: StudentAssignmentCardProps) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const Icon = TYPE_ICONS[a.type];
  const finished = isFinished(progress.status);
  /* A test's best result, with how many questions it had. */
  const best = progress.bestQuestions !== null ? bestResultLine(progress, t) : null;

  return (
    <li className="flex flex-col gap-3 rounded-2xl bg-(--color-surface) px-4 py-4 shadow-[0_4px_14px_rgba(20,24,40,0.05)]">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-(--color-home-nav-sel-bg) text-(--color-primary-blue)">
          <Icon size={20} weight="bold" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[16px] leading-snug font-bold break-words text-(--color-primary-blue-dark)">
            {a.title || t('assignments.untitled')}
          </span>
          <span className="text-[13px] font-medium text-(--color-text-secondary)">{whatToDo(a, t)}</span>
          {classLine && <span className="text-[13px] font-medium text-(--color-text-secondary)">{classLine}</span>}
          {best && (
            <span className="text-[13px] font-semibold text-(--color-primary-blue-dark)">
              {t('assignments.best', { result: best })}
            </span>
          )}
        </span>
        {progress.status !== 'open' && (
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${STATUS_STYLE[progress.status]}`}>
            {statusLabel(progress.status, t)}
          </span>
        )}
      </div>

      {a.note && (
        <p className="rounded-xl bg-(--color-hover-wash) px-3 py-2 text-[14px] leading-snug font-medium whitespace-pre-line text-(--color-primary-blue-dark)">
          {a.note}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <ProgressBar done={progress.done} needed={progress.needed} label={t('assignments.progressLabel')} />
        <span
          className={`text-[13px] font-semibold ${progress.status === 'overdue' ? 'text-(--color-cs-red)' : 'text-(--color-text-secondary)'}`}
        >
          {dueLabel(a.dueAt, locale, t)}
        </span>
        {!readOnly && (
          <Link
            {...startLink(a)}
            className={`flex h-10 items-center gap-1.5 rounded-xl px-4 text-[14px] font-bold transition-transform active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none ${
              finished
                ? 'border border-(--color-auth-field-border) bg-(--color-surface) text-(--color-primary-blue)'
                : 'bg-(--color-primary-blue-solid) text-white hover:brightness-105'
            }`}
          >
            {finished ? t('assignments.again') : t('assignments.start')}
            <ArrowRight size={16} weight="bold" aria-hidden />
          </Link>
        )}
      </div>
    </li>
  );
};
