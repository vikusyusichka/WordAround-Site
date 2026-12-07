/* Words for an assignment: what to do, when it's due, how it's going.
   Shared by the student's and the teacher's screens. */
import type { TFunction } from 'i18next';
import type { ComponentType } from 'react';
import { Exam, Folder, Stack, type IconProps } from '@phosphor-icons/react';

import {
  ALL_QUESTIONS,
  type Assignment,
  type AssignmentMode,
  type AssignmentProgress,
  type AssignmentStatus,
  type AssignmentType,
} from '@/lib/assignments/model';

export const TYPE_ICONS: Record<AssignmentType, ComponentType<IconProps>> = {
  set: Stack,
  folder: Folder,
  customTest: Exam,
};

export const modeLabel = (mode: AssignmentMode, t: TFunction): string =>
  mode === 'any' ? t('assignments.mode.any') : t(`activity.kinds.${mode}`);

/** "Memorize · 3 times · at least 80%", "Test · once · every card", "Own test · once". */
export const whatToDo = (
  a: Pick<Assignment, 'type' | 'mode' | 'count' | 'minPercent' | 'minQuestions'>,
  t: TFunction,
): string => {
  const parts =
    a.type === 'customTest'
      ? [t('assignments.type.customTest'), t('assignments.times', { count: a.count })]
      : [
          modeLabel(a.mode, t),
          t(a.type === 'folder' ? 'assignments.timesEach' : 'assignments.times', { count: a.count }),
        ];
  if (a.minQuestions !== null) {
    parts.push(
      a.minQuestions >= ALL_QUESTIONS
        ? t('assignments.everyCard')
        : t('assignments.minQuestions', { count: a.minQuestions }),
    );
  }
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

/** "100% · 1 of 20 cards checked": the best result and how much of the set
    it covered, so a perfect score on one question reads as what it is. */
export const bestResultLine = (p: AssignmentProgress, t: TFunction): string | null => {
  if (p.bestPercent === null) return null;
  const parts = [`${p.bestPercent}%`];
  if (p.bestQuestions !== null) {
    parts.push(
      p.cards !== null
        ? t('assignments.checkedOf', { done: p.bestQuestions, count: p.cards })
        : t('assignments.questionsAnswered', { count: p.bestQuestions }),
    );
  }
  return parts.join(' · ');
};

export const statusLabel = (status: AssignmentStatus, t: TFunction): string => t(`assignments.status.${status}`);
