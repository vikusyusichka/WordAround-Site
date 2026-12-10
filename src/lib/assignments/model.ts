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

/* A set test counts only with enough questions: a student who left the
   question count at 1 (the test remembers the last count used) answered one
   question of 20 and had the homework marked done at 100% (QA). The teacher
   picks the minimum; "every card" is stored as ALL_QUESTIONS and comes down
   to the set's size. */
export const ALL_QUESTIONS = 50;
export const MIN_QUESTION_CHOICES: readonly number[] = [5, 10, 20, ALL_QUESTIONS];

const isType = (v: unknown): v is AssignmentType => ASSIGNMENT_TYPES.includes(v as AssignmentType);
const isMode = (v: unknown): v is AssignmentMode => ASSIGNMENT_MODES.includes(v as AssignmentMode);

/** A set as the assignment knew it when it was given. */
export interface AssignedSet {
  id: string;
  title: string;
  /** Cards that can be tested, when it was assigned; unknown on older ones. */
  cards?: number;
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
  /** A set test counts only with at least this many questions (capped at
      the set's cards); null for other work and for older assignments. */
  minQuestions: number | null;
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

const questionsOrNull = (n: unknown): number | null =>
  typeof n === 'number' && Number.isFinite(n) && n >= 1 ? Math.min(ALL_QUESTIONS, Math.round(n)) : null;

const cardsOrUndefined = (n: unknown): number | undefined =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;

/** Only a set test asks for a number of questions. */
const takesMinQuestions = (a: Pick<Assignment, 'type' | 'mode'>): boolean =>
  a.type !== 'customTest' && a.mode === 'setTest';

export const assignmentData = (a: NewAssignment, now: number) => ({
  type: a.type,
  targetId: a.targetId,
  title: a.title,
  sets: a.sets.map((s) => ({
    id: s.id,
    title: s.title,
    ...(cardsOrUndefined(s.cards) !== undefined ? { cards: cardsOrUndefined(s.cards) } : {}),
  })),
  mode: a.type === 'customTest' ? 'any' : a.mode,
  count: clampCount(a.count),
  minPercent: percentOrNull(a.minPercent),
  minQuestions: takesMinQuestions(a) ? questionsOrNull(a.minQuestions) : null,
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
        if (typeof o.id !== 'string' || !o.id) return [];
        const cards = cardsOrUndefined(o.cards);
        return [{ id: o.id, title: typeof o.title === 'string' ? o.title : '', ...(cards !== undefined ? { cards } : {}) }];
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
    minQuestions:
      data.type !== 'customTest' && data.mode === 'setTest' ? questionsOrNull(data.minQuestions) : null,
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
  /** Questions answered in the attempt with that score (a set test), so a
      100% on 1 question of 20 reads as what it is. */
  bestQuestions: number | null;
  /** Cards in that attempt's set when the work was given; null for a test
      or an older assignment. */
  cards: number | null;
}

/** Questions a set test on this set needs to count; null when any number does. */
export const requiredQuestions = (a: Assignment, setId: string): number | null => {
  if (a.minQuestions === null) return null;
  const cards = a.sets.find((s) => s.id === setId)?.cards;
  return cards !== undefined && cards > 0 ? Math.min(a.minQuestions, cards) : a.minQuestions;
};

/** Whether one finished exercise counts towards the assignment's tally —
    also what the test's result screen tells the student. */
export const countsFor = (a: Assignment, e: Pick<ActivityEvent, 'kind' | 'refId' | 'percent' | 'total'>): boolean => {
  if (a.minPercent !== null && (e.percent === undefined || e.percent < a.minPercent)) return false;
  if (e.kind !== 'setTest' || e.refId === undefined) return true;
  const needed = requiredQuestions(a, e.refId);
  return needed === null || (e.total ?? 0) >= needed;
};

/** The sets or test whose exercises count. */
export const assignmentRefIds = (a: Pick<Assignment, 'type' | 'targetId' | 'sets'>): string[] =>
  a.type === 'customTest' ? [a.targetId] : a.type === 'folder' ? a.sets.map((s) => s.id) : [a.targetId];

/** The way of practising matches what was asked. */
const rightKind = (a: Assignment, e: ActivityEvent): boolean => {
  if (a.type === 'customTest') return e.kind === 'customTest';
  if (a.mode === 'any') return SET_KINDS.includes(e.kind);
  return e.kind === a.mode;
};

export const assignmentProgress = (
  a: Assignment,
  events: ActivityEvent[],
  now: number = Date.now(),
): AssignmentProgress => {
  const targets = assignmentRefIds(a);
  const since = events.filter(
    (e) => e.refId !== undefined && targets.includes(e.refId) && e.startedAt >= a.createdAt && rightKind(a, e),
  );
  const counted = since.filter((e) => countsFor(a, e)).sort((x, y) => x.startedAt - y.startedAt);

  let done = 0;
  let completedAt: number | null = targets.length > 0 ? a.createdAt : null;
  for (const id of targets) {
    const forTarget = counted.filter((e) => e.refId === id);
    done += Math.min(a.count, forTarget.length);
    const reached = forTarget[a.count - 1];
    completedAt = reached && completedAt !== null ? Math.max(completedAt, reached.startedAt) : null;
  }

  /* The best attempt that counts, else the best at all — its score and its
     questions, so a 100% on 1 question that did not count is not shown as
     the result. */
  const scored = (counted.length > 0 ? counted : since).filter((e) => e.percent !== undefined);
  const best = scored.reduce<ActivityEvent | null>(
    (top, e) =>
      !top || e.percent! > top.percent! || (e.percent === top.percent && (e.total ?? 0) > (top.total ?? 0)) ? e : top,
    null,
  );
  const status: AssignmentStatus =
    completedAt !== null ? (completedAt <= a.dueAt ? 'done' : 'late') : now > a.dueAt ? 'overdue' : 'open';

  return {
    done,
    needed: a.count * targets.length,
    completedAt,
    status,
    bestPercent: best?.percent ?? null,
    bestQuestions: best?.kind === 'setTest' && best.total !== undefined ? best.total : null,
    cards: best?.kind === 'setTest' ? (a.sets.find((s) => s.id === best.refId)?.cards ?? null) : null,
  };
};

/** The exercise is on this work's set or test, done the way asked, after it
    was given. */
const accepts = (a: Assignment, e: ActivityEvent): boolean =>
  e.refId !== undefined && assignmentRefIds(a).includes(e.refId) && e.startedAt >= a.createdAt && rightKind(a, e);

/** Which exercises go towards which piece of work. One attempt is one piece
    of homework (QA: one test closed two assignments on the same set):
    - started from an assignment, it belongs to that one alone (and to none
      here when that one is in another class or gone);
    - otherwise it goes to the soonest-due work that accepts it and still
      needs it, else the first that would count it, so a spare attempt still
      shows as a best result.
    An attempt that counts for nothing (too few questions, too low a score)
    is shown with every piece it was meant for, and closes none. */
export const allocateEvents = (
  assignments: Assignment[],
  events: ActivityEvent[],
): Map<string, ActivityEvent[]> => {
  const out = new Map(assignments.map((a) => [a.id, [] as ActivityEvent[]]));
  const byId = new Map(assignments.map((a) => [a.id, a]));
  const order = [...assignments].sort((x, y) => x.dueAt - y.dueAt || x.createdAt - y.createdAt);
  /* Times counted so far, by assignment and set. */
  const counted = new Map<string, number>();
  const key = (a: Assignment, refId: string) => `${a.id}|${refId}`;
  const give = (a: Assignment, e: ActivityEvent) => {
    out.get(a.id)!.push(e);
    if (countsFor(a, e)) counted.set(key(a, e.refId!), (counted.get(key(a, e.refId!)) ?? 0) + 1);
  };

  for (const e of [...events].sort((x, y) => x.startedAt - y.startedAt)) {
    if (e.assignmentId) {
      const own = byId.get(e.assignmentId);
      if (own && accepts(own, e)) give(own, e);
      continue;
    }
    const takers = order.filter((a) => accepts(a, e));
    const counting = takers.filter((a) => countsFor(a, e));
    if (counting.length === 0) {
      for (const a of takers) out.get(a.id)!.push(e);
      continue;
    }
    const needy = counting.find((a) => (counted.get(key(a, e.refId!)) ?? 0) < a.count);
    give(needy ?? counting[0]!, e);
  }
  return out;
};

/** Every piece of work's progress, each attempt counted for one only. */
export const progressByAssignment = (
  assignments: Assignment[],
  events: ActivityEvent[],
  now: number = Date.now(),
): Map<string, AssignmentProgress> => {
  const shares = allocateEvents(assignments, events);
  return new Map(assignments.map((a) => [a.id, assignmentProgress(a, shares.get(a.id) ?? [], now)]));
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
  const progress = progressByAssignment(assignments, events, now);
  for (const a of assignments) {
    const { status } = progress.get(a.id)!;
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

/** What the set test is told about the homework it is for. */
export interface HomeworkSearch {
  class?: string;
  assignment?: string;
}

const searchText = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** Reads ?class=…&assignment=… for the pages a homework test passes through. */
export const homeworkSearch = (search: Record<string, unknown>): HomeworkSearch => ({
  class: searchText(search.class),
  assignment: searchText(search.assignment),
});

/** Only a complete pair is passed on. */
export const passHomework = (h: HomeworkSearch | undefined): HomeworkSearch | undefined =>
  h?.class && h.assignment ? { class: h.class, assignment: h.assignment } : undefined;

/** Whether this assignment's work includes a test on this set. */
export const coversSet = (a: Pick<Assignment, 'type' | 'targetId' | 'sets'>, setId: string): boolean =>
  a.type === 'folder' ? a.sets.some((s) => s.id === setId) : a.type === 'set' && a.targetId === setId;

/** Where a student starts the work. A set test also gets the assignment, so
    it starts with enough questions and says at the end whether it counted —
    for a folder too, carried through the folder and set pages to the test
    (QA: a folder's test offered 2 questions of 9 and never said why it
    didn't count). */
export const startLink = (
  a: Pick<Assignment, 'type' | 'targetId' | 'mode'> & Partial<Pick<Assignment, 'id' | 'classId'>>,
):
  | { to: '/sets/$id' | '/sets/$id/memorize'; params: { id: string } }
  | { to: '/sets/$id/test'; params: { id: string }; search?: HomeworkSearch }
  | { to: '/f/$folderId'; params: { folderId: string }; search?: HomeworkSearch }
  | { to: '/t/$testId'; params: { testId: string } } => {
  if (a.type === 'customTest') return { to: '/t/$testId', params: { testId: a.targetId } };
  if (a.type === 'folder') {
    return a.mode === 'setTest' && a.id && a.classId
      ? { to: '/f/$folderId', params: { folderId: a.targetId }, search: { class: a.classId, assignment: a.id } }
      : { to: '/f/$folderId', params: { folderId: a.targetId } };
  }
  if (a.mode === 'memorize') return { to: '/sets/$id/memorize', params: { id: a.targetId } };
  if (a.mode === 'setTest') {
    return a.id && a.classId
      ? { to: '/sets/$id/test', params: { id: a.targetId }, search: { class: a.classId, assignment: a.id } }
      : { to: '/sets/$id/test', params: { id: a.targetId } };
  }
  return { to: '/sets/$id', params: { id: a.targetId } };
};
