/* What a learner did, as the account keeps it — for their own "My stats" page
   and, once they join a class, for their teachers.

   Two records, both under users/{uid}/:
   - activityEvents/{id}: one finished exercise — what it was (kind, set or
     text title), when, how long, and how it went (right answers, percent,
     band, words). Titles and results only: never the cards, notes or essay
     text themselves.
   - activityDays/{YYYY-MM-DD}: the day's totals — time in the app while the
     tab was open and in use, split by area, plus exercises and words. Written
     with increment() so several tabs add up instead of overwriting.

   Only the web app writes these; practice on the iPhone app is not counted. */
import { startOfLocalDay } from '@/lib/localDay';

/** Where time is spent: one list covering the app's sections and skills. */
export type ActivityArea =
  | 'cards'
  | 'speaking'
  | 'listening'
  | 'reading'
  | 'writing'
  | 'grammar'
  | 'exams'
  | 'other';

/** Display order. */
export const ACTIVITY_AREAS: ActivityArea[] = [
  'cards',
  'speaking',
  'listening',
  'reading',
  'writing',
  'grammar',
  'exams',
  'other',
];

export const isActivityArea = (value: unknown): value is ActivityArea =>
  ACTIVITY_AREAS.includes(value as ActivityArea);

/** The area a page belongs to, from its address. */
export const areaForPath = (pathname: string): ActivityArea => {
  const path = pathname.replace(/\/+$/, '') || '/';
  const under = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
  if (under('/practice/speaking')) return 'speaking';
  if (under('/practice/listening')) return 'listening';
  if (under('/practice/reading')) return 'reading';
  if (under('/practice/writing')) return 'writing';
  if (under('/sets') || under('/folders') || under('/create') || under('/s') || under('/f')) return 'cards';
  if (under('/notes')) return 'grammar';
  if (under('/exams') || under('/t')) return 'exams';
  return 'other';
};

/** What kind of exercise an event is. `mode` narrows it where a kind has
    several (speaking: debate, shadowing…; listening: from text, audio…). */
export type ActivityKind =
  | 'flashcards'
  | 'memorize'
  | 'setTest'
  | 'writeWords'
  | 'essay'
  | 'grammarQuiz'
  | 'grammarReview'
  | 'reading'
  | 'speedReading'
  | 'story'
  | 'listening'
  | 'speaking'
  | 'customTest'
  | 'exam';

export const ACTIVITY_KINDS: ActivityKind[] = [
  'flashcards',
  'memorize',
  'setTest',
  'writeWords',
  'essay',
  'grammarQuiz',
  'grammarReview',
  'reading',
  'speedReading',
  'story',
  'listening',
  'speaking',
  'customTest',
  'exam',
];

export const AREA_FOR_KIND: Record<ActivityKind, ActivityArea> = {
  flashcards: 'cards',
  memorize: 'cards',
  setTest: 'cards',
  writeWords: 'writing',
  essay: 'writing',
  grammarQuiz: 'grammar',
  grammarReview: 'grammar',
  reading: 'reading',
  speedReading: 'reading',
  story: 'reading',
  listening: 'listening',
  speaking: 'speaking',
  customTest: 'exams',
  exam: 'exams',
};

/** Kinds done on a set's cards: what "practise set X" counts. */
export const SET_KINDS: ActivityKind[] = ['flashcards', 'memorize', 'setTest', 'writeWords'];

export interface ActivityResult {
  correct?: number;
  total?: number;
  /** 0–100. */
  percent?: number;
  /** Exams scored in bands (IELTS 6.5). */
  band?: number;
  /** Exams scored in points, and whether that passes. */
  points?: number;
  passed?: boolean;
  /** Words written. */
  words?: number;
  /** Cards, phrases or questions gone through, where nothing is marked. */
  items?: number;
}

export interface ActivityEvent extends ActivityResult {
  id: string;
  kind: ActivityKind;
  mode?: string;
  /** The set, test, text or exam it was done on. */
  refId?: string;
  /** Its title at the time, so the list reads without looking it up. */
  title?: string;
  /** The homework it was started from: it then counts for that one only. */
  assignmentId?: string;
  /** An earlier record of the same exercise that this one takes the place
      of (an essay checked again after edits). Records can only be added,
      never changed, so the newer one wins when the log is read. */
  replaces?: string;
  startedAt: number;
  durationSec: number;
  /** Local day it began on, YYYY-MM-DD: the day lists and totals use. */
  day: string;
  createdAt: number;
}

/** What a finished exercise reports; the rest is filled in. */
export interface NewActivityEvent extends ActivityResult {
  kind: ActivityKind;
  mode?: string;
  refId?: string;
  title?: string;
  assignmentId?: string;
  replaces?: string;
  /** When it began. Without it the duration is counted back from now. */
  startedAt?: number;
  durationSec?: number;
}

export interface ActivityDay {
  day: string;
  /** Seconds the app was open and in use. */
  activeSec: number;
  /** Those seconds by area. */
  areas: Partial<Record<ActivityArea, number>>;
  exercises: number;
  words: number;
}

// MARK: - Days

const pad = (n: number) => String(n).padStart(2, '0');

/** The local calendar day of a moment, as YYYY-MM-DD. */
export const dayKey = (at: number | Date): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Local midnight of a YYYY-MM-DD day. */
export const dayStart = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number);
  return startOfLocalDay(new Date(y, (m ?? 1) - 1, d ?? 1));
};

/** The `count` days ending with the day of `at`, oldest first. */
export const lastDays = (count: number, at: number | Date = Date.now()): string[] => {
  const end = new Date(startOfLocalDay(at));
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(end);
    d.setDate(d.getDate() - (count - 1 - i));
    return dayKey(d);
  });
};

// MARK: - Building and reading

const MAX_TITLE = 200;

const finiteOrUndefined = (value: unknown, min = 0): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= min ? value : undefined;

/** A complete event from what an exercise reported. Drops anything that is
    not a sensible number, so a bad value never reaches the account. */
export const buildActivityEvent = (
  input: NewActivityEvent,
  id: string,
  now: number = Date.now(),
): ActivityEvent => {
  const reported = finiteOrUndefined(input.durationSec);
  const startedAt =
    finiteOrUndefined(input.startedAt) !== undefined && (input.startedAt as number) <= now
      ? (input.startedAt as number)
      : now - Math.round((reported ?? 0) * 1000);
  const durationSec = Math.round(reported ?? Math.max(0, (now - startedAt) / 1000));
  const event: ActivityEvent = {
    id,
    kind: input.kind,
    startedAt,
    durationSec,
    day: dayKey(startedAt),
    createdAt: now,
  };
  if (input.mode) event.mode = input.mode;
  if (input.refId) event.refId = input.refId;
  if (input.assignmentId) event.assignmentId = input.assignmentId;
  if (input.replaces) event.replaces = input.replaces;
  const title = input.title?.trim();
  if (title) event.title = title.slice(0, MAX_TITLE);
  const numbers: (keyof ActivityResult)[] = ['correct', 'total', 'percent', 'band', 'points', 'words', 'items'];
  for (const key of numbers) {
    const value = finiteOrUndefined(input[key]);
    if (value !== undefined) (event as unknown as Record<string, number>)[key] = value;
  }
  if (event.percent === undefined && event.correct !== undefined && event.total) {
    event.percent = Math.round((event.correct / event.total) * 100);
  }
  if (typeof input.passed === 'boolean') event.passed = input.passed;
  return event;
};

const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** An event as stored, or null if it isn't one. */
export const activityEventFrom = (id: string, raw: unknown): ActivityEvent | null => {
  const r = obj(raw);
  if (!ACTIVITY_KINDS.includes(r.kind as ActivityKind)) return null;
  const createdAt = num(r.createdAt);
  const event: ActivityEvent = {
    id,
    kind: r.kind as ActivityKind,
    startedAt: num(r.startedAt) || createdAt,
    durationSec: Math.max(0, num(r.durationSec)),
    day: typeof r.day === 'string' ? r.day : dayKey(num(r.startedAt) || createdAt),
    createdAt,
  };
  if (typeof r.mode === 'string' && r.mode) event.mode = r.mode;
  if (typeof r.refId === 'string' && r.refId) event.refId = r.refId;
  if (typeof r.assignmentId === 'string' && r.assignmentId) event.assignmentId = r.assignmentId;
  if (typeof r.replaces === 'string' && r.replaces) event.replaces = r.replaces;
  if (typeof r.title === 'string' && r.title) event.title = r.title;
  for (const key of ['correct', 'total', 'percent', 'band', 'points', 'words', 'items'] as const) {
    const value = finiteOrUndefined(r[key]);
    if (value !== undefined) event[key] = value;
  }
  if (typeof r.passed === 'boolean') event.passed = r.passed;
  return event;
};

/** The log as it reads: a record another one replaced is left out, so an
    essay checked three times is one exercise with its latest result. */
export const withoutReplaced = (events: ActivityEvent[]): ActivityEvent[] => {
  const replaced = new Set(events.flatMap((e) => (e.replaces ? [e.replaces] : [])));
  return replaced.size === 0 ? events : events.filter((e) => !replaced.has(e.id));
};

/** A day as stored. Missing fields read as nothing done. */
export const activityDayFrom = (key: string, raw: unknown): ActivityDay => {
  const r = obj(raw);
  const areas: ActivityDay['areas'] = {};
  for (const [area, value] of Object.entries(obj(r.areas))) {
    if (isActivityArea(area) && num(value) > 0) areas[area] = num(value);
  }
  return {
    day: typeof r.day === 'string' ? r.day : key,
    activeSec: Math.max(0, num(r.activeSec)),
    areas,
    exercises: Math.max(0, num(r.exercises)),
    words: Math.max(0, num(r.words)),
  };
};
