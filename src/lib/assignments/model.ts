/* Work a teacher sets for a class: "practise set X with Memorize 5 times by
   5 December", "score at least 80% in this test", "go through every set in
   this folder twice".

   Nothing counts an assignment's progress separately. It is read off the
   student's activity log (see lib/activity): the exercises done on the
   assigned set or test, the right way, since the assignment was given. So
   the student and the teacher always see the same number, and practice done
   before the work was set never counts towards it.

   Stored at classes/{classId}/assignments/{id}: the teacher writes, the
   class's students read (see firestore.rules). */
import { SET_KINDS, type ActivityEvent } from '@/lib/activity/model';
import { tsToMillis } from '@/lib/firestore';

export type AssignmentType = 'set' | 'folder' | 'customTest';

/** How a set has to be practised. `any` takes every way of practising a set. */
export type AssignmentMode = 'any' | 'flashcards' | 'memorize' | 'setTest' | 'writeWords';

export const ASSIGNMENT_TYPES: readonly AssignmentType[] = ['set', 'folder', 'customTest'];
export const ASSIGNMENT_MODES: readonly AssignmentMode[] = ['any', 'flashcards', 'memorize', 'setTest', 'writeWords'];

export const MAX_ASSIGNMENT_COUNT = 20;
export const MIN_PERCENT_CHOICES: readonly number[] = [60, 70, 80, 90, 100];
export const ASSIGNMENT_NOTE_MAX = 300;

const isType = (v: unknown): v is AssignmentType => ASSIGNMENT_TYPES.includes(v as AssignmentType);
const isMode = (v: unknown): v is AssignmentMode => ASSIGNMENT_MODES.includes(v as AssignmentMode);

/** A set as the assignment knew it when it was given. */
export interface AssignedSet {
  id: string;
  title: string;
}

export interface Assignment {
  id: string;
  classId: string;
  type: AssignmentType;
  /** The set, folder or test. */
  targetId: string;
  /** Its title when assigned. */
  title: string;
  /** The sets to practise: the set itself, or a folder's sets when it was
      assigned. Empty for a test. */
  sets: AssignedSet[];
  /** For sets and folders; a test is just taken. */
  mode: AssignmentMode;
  /** How many times each set (or the test) has to be done. */
  count: number;
  /** Only results at least this good count, when set. */
  minPercent: number | null;
  /** The end of the due day, local to the teacher. */
  dueAt: number;
  createdAt: number;
  /** A word from the teacher, optional. */
  note: string;
}

export type NewAssignment = Omit<Assignment, 'id' | 'classId' | 'createdAt'>;

/** The last millisecond of a YYYY-MM-DD day, local time. */
export const endOfDay = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1, 23, 59, 59, 999).getTime();
};

const clampCount = (n: unknown): number =>
  Math.min(MAX_ASSIGNMENT_COUNT, Math.max(1, Math.round(typeof n === 'number' && Number.isFinite(n) ? n : 1)));

const percentOrNull = (n: unknown): number | null =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 100 ? Math.round(n) : null;

export const assignmentData = (a: NewAssignment, now: number) => ({
  type: a.type,
  targetId: a.targetId,
  title: a.title,
  sets: a.sets.map((s) => ({ id: s.id, title: s.title })),
  mode: a.type === 'customTest' ? 'any' : a.mode,
  count: clampCount(a.count),
  minPercent: percentOrNull(a.minPercent),
  dueAt: a.dueAt,
  createdAt: now,
  note: a.note.trim().slice(0, ASSIGNMENT_NOTE_MAX),
});

export const assignmentFromFirestore = (
  classId: string,
  id: string,
  data: Record<string, unknown>,
): Assignment | null => {
  const targetId = typeof data.targetId === 'string' ? data.targetId : '';
  if (!isType(data.type) || !targetId) return null;
  const sets = Array.isArray(data.sets)
    ? data.sets.flatMap((s: unknown) => {
        const o = (s ?? {}) as Record<string, unknown>;
        return typeof o.id === 'string' && o.id ? [{ id: o.id, title: typeof o.title === 'string' ? o.title : '' }] : [];
      })
    : [];
  return {
    id,
    classId,
    type: data.type,
    targetId,
    title: typeof data.title === 'string' ? data.title : '',
    sets,
    mode: isMode(data.mode) ? data.mode : 'any',
    count: clampCount(data.count),
    minPercent: percentOrNull(data.minPercent),
    dueAt: tsToMillis(data.dueAt),
    createdAt: tsToMillis(data.createdAt),
    note: typeof data.note === 'string' ? data.note : '',
  };
};

// MARK: - Progress

export type AssignmentStatus = 'open' | 'done' | 'late' | 'overdue';

export interface AssignmentProgress {
  /** Times done so far, each set capped at the count asked for. */
  done: number;
  /** Times asked for in all: the count, times the number of sets. */
  needed: number;
  /** When the last time needed was done; null while it isn't finished. */
  completedAt: number | null;
  status: AssignmentStatus;
  /** Best score in the counted way of practising, if it gives one. */
  bestPercent: number | null;
}

/** The sets or test whose exercises count. */
export const assignmentRefIds = (a: Pick<Assignment, 'type' | 'targetId' | 'sets'>): string[] =>
  a.type === 'customTest' ? [a.targetId] : a.type === 'folder' ? a.sets.map((s) => s.id) : [a.targetId];

/** The way of practising matches what was asked. */
const rightKind = (a: Assignment, e: ActivityEvent): boolean => {
  if (a.type === 'customTest') return e.kind === 'customTest';
  if (a.mode === 'any') return SET_KINDS.includes(e.kind);
  return e.kind === a.mode;
};

const goodEnough = (a: Assignment, e: ActivityEvent): boolean =>
  a.minPercent === null || (e.percent !== undefined && e.percent >= a.minPercent);

export const assignmentProgress = (
  a: Assignment,
  events: ActivityEvent[],
  now: number = Date.now(),
): AssignmentProgress => {
  const targets = assignmentRefIds(a);
  const since = events.filter(
    (e) => e.refId !== undefined && targets.includes(e.refId) && e.startedAt >= a.createdAt && rightKind(a, e),
  );
  const counted = since.filter((e) => goodEnough(a, e)).sort((x, y) => x.startedAt - y.startedAt);

  let done = 0;
  let completedAt: number | null = targets.length > 0 ? a.createdAt : null;
  for (const id of targets) {
    const forTarget = counted.filter((e) => e.refId === id);
    done += Math.min(a.count, forTarget.length);
    const reached = forTarget[a.count - 1];
    completedAt = reached && completedAt !== null ? Math.max(completedAt, reached.startedAt) : null;
  }

  const percents = since.flatMap((e) => (e.percent === undefined ? [] : [e.percent]));
  const status: AssignmentStatus =
    completedAt !== null ? (completedAt <= a.dueAt ? 'done' : 'late') : now > a.dueAt ? 'overdue' : 'open';

  return {
    done,
    needed: a.count * targets.length,
    completedAt,
    status,
    bestPercent: percents.length > 0 ? Math.max(...percents) : null,
  };
};

export const isFinished = (status: AssignmentStatus): boolean => status === 'done' || status === 'late';

export interface AssignmentTally {
  /** Finished, on time or late. */
  done: number;
  /** All the class's work. */
  total: number;
  /** Past due and not finished. */
  overdue: number;
}

/** How much of a class's work one student has finished. */
export const assignmentTally = (
  assignments: Assignment[],
  events: ActivityEvent[],
  now: number = Date.now(),
): AssignmentTally => {
  let done = 0;
  let overdue = 0;
  for (const a of assignments) {
    const { status } = assignmentProgress(a, events, now);
    if (isFinished(status)) done += 1;
    else if (status === 'overdue') overdue += 1;
  }
  return { done, total: assignments.length, overdue };
};

/** Unfinished first, soonest due first; finished after, most recent due first. */
export const sortForStudent = <T extends { assignment: Assignment; progress: AssignmentProgress }>(items: T[]): T[] =>
  [...items].sort((x, y) => {
    const fx = isFinished(x.progress.status);
    const fy = isFinished(y.progress.status);
    if (fx !== fy) return fx ? 1 : -1;
    return fx ? y.assignment.dueAt - x.assignment.dueAt : x.assignment.dueAt - y.assignment.dueAt;
  });

/** Soonest due first; past ones after, most recent first. */
export const sortForTeacher = (assignments: Assignment[], now: number = Date.now()): Assignment[] =>
  [...assignments].sort((x, y) => {
    const px = x.dueAt < now;
    const py = y.dueAt < now;
    if (px !== py) return px ? 1 : -1;
    return px ? y.dueAt - x.dueAt : x.dueAt - y.dueAt;
  });

/** Where a student starts the work. */
export const startLink = (
  a: Pick<Assignment, 'type' | 'targetId' | 'mode'>,
):
  | { to: '/sets/$id' | '/sets/$id/memorize' | '/sets/$id/test'; params: { id: string } }
  | { to: '/f/$folderId'; params: { folderId: string } }
  | { to: '/t/$testId'; params: { testId: string } } => {
  if (a.type === 'customTest') return { to: '/t/$testId', params: { testId: a.targetId } };
  if (a.type === 'folder') return { to: '/f/$folderId', params: { folderId: a.targetId } };
  if (a.mode === 'memorize') return { to: '/sets/$id/memorize', params: { id: a.targetId } };
  if (a.mode === 'setTest') return { to: '/sets/$id/test', params: { id: a.targetId } };
  return { to: '/sets/$id', params: { id: a.targetId } };
};
