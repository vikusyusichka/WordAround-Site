import { describe, expect, it } from 'vitest';

import type { ActivityEvent, ActivityKind } from '@/lib/activity/model';

import {
  assignmentData,
  assignmentFromFirestore,
  assignmentProgress,
  assignmentTally,
  countsFor,
  coversSet,
  homeworkSearch,
  passHomework,
  progressByAssignment,
  endOfDay,
  sortForStudent,
  sortForTeacher,
  startLink,
  type Assignment,
} from './model';

const DAY = 24 * 3600 * 1000;
const T0 = new Date(2026, 11, 1, 9, 0).getTime();

const base: Assignment = {
  id: 'a1',
  classId: 'c1',
  type: 'set',
  targetId: 'set1',
  title: 'Verbs',
  sets: [{ id: 'set1', title: 'Verbs' }],
  mode: 'any',
  count: 3,
  minPercent: null,
  minQuestions: null,
  dueAt: T0 + 4 * DAY,
  createdAt: T0,
  note: '',
};

let seq = 0;
const ev = (kind: ActivityKind, refId: string, startedAt: number, percent?: number, total?: number): ActivityEvent => ({
  id: `e${++seq}`,
  kind,
  refId,
  startedAt,
  durationSec: 60,
  day: '',
  createdAt: startedAt,
  ...(percent === undefined ? {} : { percent }),
  ...(total === undefined ? {} : { total }),
});

describe('progress', () => {
  it('counts every way of practising a set, from when the work was given', () => {
    const p = assignmentProgress(
      base,
      [
        ev('flashcards', 'set1', T0 - DAY),
        ev('flashcards', 'set1', T0 + 1),
        ev('memorize', 'set1', T0 + 2),
        ev('speaking', 'set1', T0 + 3),
        ev('flashcards', 'other', T0 + 4),
      ],
      T0 + DAY,
    );
    expect(p).toMatchObject({ done: 2, needed: 3, completedAt: null, status: 'open' });
  });

  it('is done when the last time needed came before the deadline', () => {
    const p = assignmentProgress(base, [1, 2, 3, 4].map((n) => ev('setTest', 'set1', T0 + n * DAY)), T0 + 5 * DAY);
    expect(p).toMatchObject({ done: 3, needed: 3, completedAt: T0 + 3 * DAY, status: 'done' });
  });

  it('is done late when it came after, and overdue while it hasn’t', () => {
    const late = assignmentProgress(base, [1, 2, 5].map((n) => ev('flashcards', 'set1', T0 + n * DAY)), T0 + 6 * DAY);
    expect(late.status).toBe('late');
    const overdue = assignmentProgress(base, [ev('flashcards', 'set1', T0 + DAY)], T0 + 6 * DAY);
    expect(overdue).toMatchObject({ done: 1, status: 'overdue' });
  });

  it('counts only the way asked for, and only good enough results', () => {
    const a: Assignment = { ...base, mode: 'setTest', count: 2, minPercent: 80 };
    const p = assignmentProgress(a, [
      ev('flashcards', 'set1', T0 + 1, 100),
      ev('setTest', 'set1', T0 + 2, 70),
      ev('setTest', 'set1', T0 + 3, 85),
    ]);
    expect(p.done).toBe(1);
    expect(p.bestPercent).toBe(85);
  });

  it('needs every set of a folder the number of times asked', () => {
    const a: Assignment = {
      ...base,
      type: 'folder',
      targetId: 'f1',
      count: 2,
      sets: [
        { id: 's1', title: 'A' },
        { id: 's2', title: 'B' },
      ],
    };
    const some = assignmentProgress(a, [ev('flashcards', 's1', T0 + 1), ev('flashcards', 's1', T0 + 2), ev('flashcards', 's1', T0 + 3)]);
    expect(some).toMatchObject({ done: 2, needed: 4, completedAt: null });
    const all = assignmentProgress(a, [
      ev('flashcards', 's1', T0 + 1),
      ev('flashcards', 's2', T0 + 2),
      ev('flashcards', 's1', T0 + 3),
      ev('flashcards', 's2', T0 + 9),
    ]);
    expect(all).toMatchObject({ done: 4, completedAt: T0 + 9, status: 'done' });
  });

  /* QA: the test remembered a count of 1, and one question of a 20-card set
     at 100% counted as the homework. */
  describe('a set test with a minimum of questions', () => {
    const a: Assignment = {
      ...base,
      mode: 'setTest',
      count: 1,
      minPercent: 100,
      minQuestions: 50,
      sets: [{ id: 'set1', title: 'Verbs', cards: 20 }],
    };

    it('does not count a test with fewer questions, however good', () => {
      const p = assignmentProgress(a, [ev('setTest', 'set1', T0 + 1, 100, 1)], T0 + DAY);
      expect(p).toMatchObject({ done: 0, status: 'open', bestPercent: 100, bestQuestions: 1, cards: 20 });
    });

    it('asks for every card at most, and counts a test of all of them', () => {
      const p = assignmentProgress(a, [ev('setTest', 'set1', T0 + 1, 100, 1), ev('setTest', 'set1', T0 + 2, 100, 20)]);
      expect(p).toMatchObject({ done: 1, status: 'done', bestPercent: 100, bestQuestions: 20 });
    });

    it('shows the best test that counted rather than a better one that did not', () => {
      const b: Assignment = { ...a, minPercent: 80, minQuestions: 10 };
      const p = assignmentProgress(b, [ev('setTest', 'set1', T0 + 1, 100, 2), ev('setTest', 'set1', T0 + 2, 90, 10)]);
      expect(p).toMatchObject({ done: 1, bestPercent: 90, bestQuestions: 10 });
    });

    it('tells a single test apart, for the result screen', () => {
      const b: Assignment = { ...a, minQuestions: 10 };
      expect(countsFor(b, { kind: 'setTest', refId: 'set1', percent: 100, total: 9 })).toBe(false);
      expect(countsFor(b, { kind: 'setTest', refId: 'set1', percent: 95, total: 10 })).toBe(false);
      expect(countsFor(b, { kind: 'setTest', refId: 'set1', percent: 100, total: 10 })).toBe(true);
    });

    it('keeps the old rule for work given before it existed', () => {
      const old: Assignment = { ...a, minQuestions: null, sets: [{ id: 'set1', title: 'Verbs' }] };
      expect(assignmentProgress(old, [ev('setTest', 'set1', T0 + 1, 100, 1)]).done).toBe(1);
    });
  });

  it('counts an own test by taking it', () => {
    const a: Assignment = { ...base, type: 'customTest', targetId: 't1', sets: [], count: 1, minPercent: 60 };
    expect(assignmentProgress(a, [ev('customTest', 't1', T0 + 1, 50)]).done).toBe(0);
    expect(assignmentProgress(a, [ev('customTest', 't1', T0 + 1, 60)]).status).toBe('done');
  });
});

/* QA: one test taken from assignment A closed assignment B on the same set too. */
describe('one attempt, one piece of work', () => {
  const a: Assignment = { ...base, id: 'A', mode: 'setTest', count: 1 };
  const b: Assignment = { ...base, id: 'B', mode: 'setTest', count: 1, dueAt: T0 + 6 * DAY };
  const tagged = (id: string, at: number): ActivityEvent => ({ ...ev('setTest', 'set1', at, 100, 3), assignmentId: id });

  it('counts a test started from one assignment for that one only', () => {
    const p = progressByAssignment([a, b], [tagged('A', T0 + 1)], T0 + DAY);
    expect(p.get('A')).toMatchObject({ done: 1, status: 'done' });
    expect(p.get('B')).toMatchObject({ done: 0, status: 'open', bestPercent: null });
  });

  it('gives a test from the set itself to the soonest work that still needs it', () => {
    const one = progressByAssignment([b, a], [ev('setTest', 'set1', T0 + 1, 100, 3)], T0 + DAY);
    expect([one.get('A')!.done, one.get('B')!.done]).toEqual([1, 0]);
    const two = progressByAssignment(
      [a, b],
      [tagged('A', T0 + 1), ev('setTest', 'set1', T0 + 2, 100, 3)],
      T0 + DAY,
    );
    expect([two.get('A')!.done, two.get('B')!.done]).toEqual([1, 1]);
  });

  it('lets a test for work in another class count for nothing here', () => {
    const p = progressByAssignment([a, b], [tagged('elsewhere', T0 + 1)], T0 + DAY);
    expect([p.get('A')!.done, p.get('B')!.done]).toEqual([0, 0]);
  });

  it('shows a test that counts for nothing with each, closing none', () => {
    const strict = { ...a, minPercent: 90 };
    const strictB = { ...b, minPercent: 90 };
    const p = progressByAssignment([strict, strictB], [ev('setTest', 'set1', T0 + 1, 50, 3)], T0 + DAY);
    expect(p.get('A')).toMatchObject({ done: 0, bestPercent: 50 });
    expect(p.get('B')).toMatchObject({ done: 0, bestPercent: 50 });
  });
});

describe('a student’s tally', () => {
  it('counts finished work, on time or late, and what is overdue', () => {
    const onTime = { ...base, id: 'a1', count: 1 };
    const late = { ...base, id: 'a2', targetId: 'set2', sets: [{ id: 'set2', title: '' }], count: 1 };
    const missed = { ...base, id: 'a3', targetId: 'set3', sets: [{ id: 'set3', title: '' }] };
    const open = { ...base, id: 'a4', targetId: 'set4', sets: [{ id: 'set4', title: '' }], dueAt: T0 + 20 * DAY };
    const events = [ev('flashcards', 'set1', T0 + DAY), ev('flashcards', 'set2', T0 + 6 * DAY)];
    expect(assignmentTally([onTime, late, missed, open], events, T0 + 7 * DAY)).toEqual({
      done: 2,
      total: 4,
      overdue: 1,
    });
  });

  it('is nothing out of nothing without any work set', () => {
    expect(assignmentTally([], [], T0)).toEqual({ done: 0, total: 0, overdue: 0 });
  });
});

describe('documents', () => {
  it('keep counts and scores in range, and a test without a way of practising', () => {
    const data = assignmentData(
      { ...base, type: 'customTest', mode: 'memorize', count: 99, minPercent: 0, note: `  ${'x'.repeat(400)} ` },
      T0,
    );
    expect(data).toMatchObject({ mode: 'any', count: 20, minPercent: null, minQuestions: null, createdAt: T0 });
    expect(data.note).toHaveLength(300);
  });

  it('read back, and an unreadable one is skipped', () => {
    const data = assignmentData(base, T0);
    expect(assignmentFromFirestore('c1', 'a1', data)).toEqual(base);
    expect(assignmentFromFirestore('c1', 'a2', { type: 'video', targetId: 'x' })).toBeNull();
    const test: Assignment = { ...base, mode: 'setTest', minQuestions: 10, sets: [{ id: 'set1', title: 'Verbs', cards: 20 }] };
    expect(assignmentFromFirestore('c1', 'a1', assignmentData(test, T0))).toEqual(test);
  });

  it('keep a minimum of questions only for a set test', () => {
    expect(assignmentData({ ...base, mode: 'flashcards', minQuestions: 10 }, T0).minQuestions).toBeNull();
    expect(assignmentData({ ...base, mode: 'setTest', minQuestions: 999 }, T0).minQuestions).toBe(50);
  });

  it('are due at the very end of the day', () => {
    const end = new Date(endOfDay('2026-12-05'));
    expect([end.getFullYear(), end.getMonth(), end.getDate(), end.getHours(), end.getMinutes()]).toEqual([
      2026, 11, 5, 23, 59,
    ]);
  });
});

describe('order', () => {
  const a = (id: string, dueAt: number): Assignment => ({ ...base, id, dueAt });

  it('puts the student’s unfinished work first, soonest due first', () => {
    const open = (id: string, dueAt: number, status: 'open' | 'done') => ({
      assignment: a(id, dueAt),
      progress: { done: 0, needed: 1, completedAt: null, status, bestPercent: null, bestQuestions: null, cards: null },
    });
    const sorted = sortForStudent([open('done', T0, 'done'), open('later', T0 + 2 * DAY, 'open'), open('soon', T0 + DAY, 'open')]);
    expect(sorted.map((x) => x.assignment.id)).toEqual(['soon', 'later', 'done']);
  });

  it('puts the teacher’s current work first, past work after', () => {
    const sorted = sortForTeacher([a('past', T0 - DAY), a('later', T0 + 2 * DAY), a('soon', T0 + DAY)], T0);
    expect(sorted.map((x) => x.id)).toEqual(['soon', 'later', 'past']);
  });
});

describe('starting the work', () => {
  it('opens the right screen', () => {
    expect(startLink({ ...base, mode: 'memorize' })).toEqual({ to: '/sets/$id/memorize', params: { id: 'set1' } });
    expect(startLink({ ...base, mode: 'setTest' })).toEqual({
      to: '/sets/$id/test',
      params: { id: 'set1' },
      search: { class: 'c1', assignment: 'a1' },
    });
    expect(startLink({ type: 'set', targetId: 'set1', mode: 'setTest' })).toEqual({ to: '/sets/$id/test', params: { id: 'set1' } });
    expect(startLink({ ...base, mode: 'any' })).toEqual({ to: '/sets/$id', params: { id: 'set1' } });
    expect(startLink({ ...base, type: 'folder', targetId: 'f1' })).toEqual({ to: '/f/$folderId', params: { folderId: 'f1' } });
    expect(startLink({ ...base, type: 'customTest', targetId: 't1' })).toEqual({ to: '/t/$testId', params: { testId: 't1' } });
  });

  /* QA: a folder's test offered 2 questions of 9 and never said it wouldn't
     count — the folder link now carries the homework on to each set's test. */
  it('carries a folder set-test homework through the folder', () => {
    expect(startLink({ ...base, type: 'folder', targetId: 'f1', mode: 'setTest' })).toEqual({
      to: '/f/$folderId',
      params: { folderId: 'f1' },
      search: { class: 'c1', assignment: 'a1' },
    });
    expect(startLink({ type: 'folder', targetId: 'f1', mode: 'setTest' })).toEqual({ to: '/f/$folderId', params: { folderId: 'f1' } });
  });

  it('knows which sets a homework covers', () => {
    const folder: Assignment = { ...base, type: 'folder', targetId: 'f1', sets: [{ id: 's1', title: 'A' }, { id: 's2', title: 'B' }] };
    expect(coversSet(folder, 's2')).toBe(true);
    expect(coversSet(folder, 'f1')).toBe(false);
    expect(coversSet(folder, 's3')).toBe(false);
    expect(coversSet(base, 'set1')).toBe(true);
    expect(coversSet(base, 'other')).toBe(false);
    expect(coversSet({ ...base, type: 'customTest', targetId: 't1', sets: [] }, 't1')).toBe(false);
  });

  it('reads and passes on only a complete homework search', () => {
    expect(homeworkSearch({ class: 'c1', assignment: 'a1', x: 1 })).toEqual({ class: 'c1', assignment: 'a1' });
    expect(homeworkSearch({ class: '', assignment: 5 })).toEqual({ class: undefined, assignment: undefined });
    expect(passHomework({ class: 'c1', assignment: 'a1' })).toEqual({ class: 'c1', assignment: 'a1' });
    expect(passHomework({ class: 'c1' })).toBeUndefined();
    expect(passHomework(undefined)).toBeUndefined();
  });
});
