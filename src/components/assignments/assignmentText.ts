/* Words for an assignment: what to do, when it's due, how it's going.
   Shared by the student's and the teacher's screens. */
import type { TFunction } from 'i18next';
import type { ComponentType } from 'react';
import { Exam, Folder, Stack, type IconProps } from '@phosphor-icons/react';

import type { Assignment, AssignmentMode, AssignmentStatus, AssignmentType } from '@/lib/assignments/model';

export const TYPE_ICONS: Record<AssignmentType, ComponentType<IconProps>> = {
  set: Stack,
  folder: Folder,
  customTest: Exam,
};

export const modeLabel = (mode: AssignmentMode, t: TFunction): string =>
  mode === 'any' ? t('assignments.mode.any') : t(`activity.kinds.${mode}`);

/** "Memorize · 3 times · at least 80%", "Own test · once". */
export const whatToDo = (a: Pick<Assignment, 'type' | 'mode' | 'count' | 'minPercent'>, t: TFunction): string => {
  const parts =
    a.type === 'customTest'
      ? [t('assignments.type.customTest'), t('assignments.times', { count: a.count })]
      : [
          modeLabel(a.mode, t),
          t(a.type === 'folder' ? 'assignments.timesEach' : 'assignments.times', { count: a.count }),
        ];
  if (a.minPercent !== null) parts.push(t('assignments.atLeast', { percent: a.minPercent }));
  return parts.join(' · ');
};

/** "Due Fri, 5 Dec" — with the time only when it isn't the end of the day. */
export const dueLabel = (dueAt: number, locale: string, t: TFunction): string =>
  t('assignments.due', {
    date: new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(dueAt),
  });

export const STATUS_STYLE: Record<AssignmentStatus, string> = {
  open: 'bg-(--color-home-nav-sel-bg) text-(--color-primary-blue-dark)',
  done: 'bg-[color-mix(in_srgb,var(--color-green-accent)_16%,transparent)] text-(--color-green-title)',
  late: 'bg-[color-mix(in_srgb,var(--color-cs-yellow)_30%,transparent)] text-(--color-primary-blue-dark)',
  overdue: 'bg-[color-mix(in_srgb,var(--color-cs-red)_14%,transparent)] text-(--color-cs-red)',
};

export const statusLabel = (status: AssignmentStatus, t: TFunction): string => t(`assignments.status.${status}`);
