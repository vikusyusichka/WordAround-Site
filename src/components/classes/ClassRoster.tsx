/* The teacher's table of the students in a class: what each one practised in
   the period (time, exercises, set practice, average result, the class's work
   done), a way into each student's full stats, and removing a student.
   Only the teacher ever sees it: students in a class don't see each other.

   It sits beside the sidebar, so the screen's width says little about its
   own: a container query decides. Wide enough, it's a real table; narrower,
   each row folds its numbers into one line under the name. */
import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { CaretRight, UserMinus } from '@phosphor-icons/react';

import { formatDuration } from '@/components/activity/activityFormat';
import { OptionPillGroup } from '@/components/practice/OptionPill';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import { ACTIVITY_RANGES, type ActivityRange, type ActivitySummary } from '@/lib/activity/summary';
import type { AssignmentTally } from '@/lib/assignments/model';
import { sortMembers, type ClassMember } from '@/lib/classes/model';

/** One student's numbers: undefined while loading, null when unreadable. */
export interface StudentStats {
  activity: ActivitySummary | null | undefined;
  work: AssignmentTally | null | undefined;
}

interface ClassRosterProps {
  classId: string;
  members: ClassMember[] | undefined;
  isError: boolean;
  onRetry: () => void;
  range: ActivityRange;
  onRangeChange: (range: ActivityRange) => void;
  stats: Map<string, StudentStats>;
  /** The class has work set, so the table has a column for it. */
  showWork: boolean;
  removingUid: string | null;
  removeFailed: boolean;
  onRemove: (member: ClassMember) => void;
}

const headCell = 'px-2 pb-2 text-[13px] font-semibold whitespace-nowrap text-(--color-text-secondary)';
const numberCell =
  'hidden px-2 py-3 text-right text-[14px] font-semibold whitespace-nowrap text-(--color-primary-blue-dark) tabular-nums @2xl:table-cell';

export const ClassRoster = ({
  classId,
  members,
  isError,
  onRetry,
  range,
  onRangeChange,
  stats,
  showWork,
  removingUid,
  removeFailed,
  onRemove,
}: ClassRosterProps) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const [pending, setPending] = useState<ClassMember | null>(null);
  const nameOf = (m: ClassMember) => m.name || t('classes.roster.unnamed');

  return (
    <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[18px] font-bold text-(--color-primary-blue-dark)">
          {members ? t('classes.roster.titleCount', { count: members.length }) : t('classes.roster.title')}
        </h2>
        {members && members.length > 0 && (
          <OptionPillGroup<ActivityRange>
            options={ACTIVITY_RANGES.map((id) => ({ id, label: t(`stats.ranges.${id}`) }))}
            value={range}
            onChange={onRangeChange}
          />
        )}
      </div>

      {isError && !members ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
            {t('classes.roster.loadError')}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {t('stats.retry')}
          </button>
        </div>
      ) : !members ? (
        <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
          {t('classes.loading')}
        </p>
      ) : members.length === 0 ? (
        <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('classes.roster.empty')}</p>
      ) : (
        <div className="@container -mx-2 overflow-x-auto">
          <table className="w-full border-collapse">
            <caption className="sr-only">{t('classes.roster.caption', { period: t(`stats.ranges.${range}`) })}</caption>
            <thead className="hidden @2xl:table-header-group">
              <tr>
                <th scope="col" className={`${headCell} text-left`}>
                  {t('classes.roster.columns.student')}
                </th>
                <th scope="col" className={`${headCell} text-right`}>
                  {t('classes.roster.columns.time')}
                </th>
                <th scope="col" className={`${headCell} text-right`}>
                  {t('classes.roster.columns.exercises')}
                </th>
                <th scope="col" className={`${headCell} text-right`}>
                  {t('classes.roster.columns.sets')}
                </th>
                <th scope="col" className={`${headCell} text-right`}>
                  {t('classes.roster.columns.average')}
                </th>
                {showWork && (
                  <th scope="col" className={`${headCell} text-right`}>
                    {t('classes.roster.columns.work')}
                  </th>
                )}
                <th scope="col" className={`${headCell} text-right`}>
                  <span className="sr-only">{t('classes.roster.columns.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sortMembers(members, locale).map((m) => (
                <StudentRow
                  key={m.uid}
                  classId={classId}
                  member={m}
                  name={nameOf(m)}
                  stats={stats.get(m.uid) ?? { activity: undefined, work: undefined }}
                  showWork={showWork}
                  isRemoving={removingUid === m.uid}
                  removeDisabled={removingUid !== null}
                  onRemove={() => setPending(m)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {removeFailed && (
        <p role="alert" className="mt-3 text-[14px] font-medium text-(--color-cs-red)">
          {t('classes.roster.removeError')}
        </p>
      )}

      {pending && (
        <ConfirmDialog
          title={t('classes.roster.removeTitle', { name: nameOf(pending) })}
          body={t('classes.roster.removeBody')}
          confirmLabel={t('classes.roster.remove')}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            onRemove(pending);
            setPending(null);
          }}
        />
      )}
    </SurfaceCard>
  );
};

const StudentRow = ({
  classId,
  member: m,
  name,
  stats,
  showWork,
  isRemoving,
  removeDisabled,
  onRemove,
}: {
  classId: string;
  member: ClassMember;
  name: string;
  stats: StudentStats;
  showWork: boolean;
  isRemoving: boolean;
  removeDisabled: boolean;
  onRemove: () => void;
}) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const a = stats.activity;
  const work = showWork ? stats.work : undefined;
  const setRounds = a ? a.sets.reduce((sum, s) => sum + s.count, 0) : 0;
  const wait = <span className="text-(--color-text-secondary)">…</span>;

  /* Narrow, the numbers read as one line under the name. */
  const line = a
    ? [
        formatDuration(a.activeSec, t),
        t('stats.exercisesCount', { count: a.exercises }),
        a.averagePercent === null ? null : t('classes.roster.averageShort', { percent: a.averagePercent }),
        work ? t('classes.roster.workShort', { done: work.done, total: work.total }) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  return (
    <tr className="border-t border-(--color-auth-field-border) first:border-t-0">
      <th scope="row" className="px-2 py-3 text-left font-normal">
        <span className="flex items-center gap-3">
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-full bg-(--color-home-nav-sel-bg) text-[15px] font-bold text-(--color-primary-blue)"
          >
            {(m.name.trim()[0] ?? '?').toLocaleUpperCase(locale)}
          </span>
          <span className="flex min-w-0 flex-col">
            <Link
              to="/classes/$id/students/$uid"
              params={{ id: classId, uid: m.uid }}
              className="flex min-w-0 items-center gap-1 text-[15px] font-bold text-(--color-primary-blue-dark) hover:underline focus-visible:underline focus-visible:outline-none"
            >
              <span className="truncate">{name}</span>
              <CaretRight size={14} weight="bold" aria-hidden className="shrink-0 text-(--color-text-secondary)" />
            </Link>
            <span className="text-[13px] font-medium text-(--color-text-secondary) @2xl:hidden">
              {a === null ? t('classes.roster.noAccess') : (line ?? '…')}
            </span>
          </span>
        </span>
      </th>

      {a === null ? (
        <td
          colSpan={showWork ? 5 : 4}
          className="hidden px-2 py-3 text-right text-[13px] font-medium text-(--color-text-secondary) @2xl:table-cell"
        >
          {t('classes.roster.noAccess')}
        </td>
      ) : (
        <>
          <td className={numberCell}>{a ? formatDuration(a.activeSec, t) : wait}</td>
          <td className={numberCell}>{a ? a.exercises : wait}</td>
          <td className={numberCell}>{a ? t('stats.sets.times', { count: setRounds }) : wait}</td>
          <td className={numberCell}>{a ? (a.averagePercent === null ? '—' : `${a.averagePercent}%`) : wait}</td>
          {showWork && (
            <td className={numberCell}>
              {work ? (
                <span className={work.overdue > 0 ? 'text-(--color-cs-red)' : undefined}>
                  {t('classes.roster.workValue', { done: work.done, total: work.total })}
                </span>
              ) : work === null ? (
                '—'
              ) : (
                wait
              )}
            </td>
          )}
        </>
      )}

      <td className="w-px py-3 pl-2 text-right">
        <button
          type="button"
          onClick={onRemove}
          disabled={removeDisabled}
          aria-label={t('classes.roster.removeNamed', { name })}
          className="ml-auto flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[14px] font-semibold text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) hover:text-(--color-cs-red) disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          <UserMinus size={18} weight="bold" aria-hidden />
          <span className="hidden whitespace-nowrap sm:inline @2xl:hidden">
            {isRemoving ? t('classes.roster.removing') : t('classes.roster.remove')}
          </span>
        </button>
      </td>
    </tr>
  );
};
