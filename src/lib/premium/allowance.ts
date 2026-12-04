/* What the free plan allows — pure rules, no storage.

   Everything a learner does themself is free. What the AI does for them is
   Premium, with a small free allowance so they can see what it is like:
   a few AI actions a day, one AI conversation or debate a day, one new story a
   day and one short transcription a week. Premium has no limit.

   Kept pure on purpose: when the Worker starts counting on the server, these
   same rules move there unchanged. */
import { addLocalDays } from '@/lib/localDay';

/** `ai` is the shared daily pool: essay topics and hints, generated texts,
    AI quizzes, speaking feedback. The other three are counted on their own
    because one of them costs as much as many single AI actions. */
export type AllowanceKind = 'ai' | 'conversation' | 'story' | 'transcription';

export const ALLOWANCE_KINDS: AllowanceKind[] = ['ai', 'conversation', 'story', 'transcription'];

export interface AllowanceRule {
  limit: number;
  /** 1 = per calendar day; 7 = over the last seven calendar days, today included. */
  periodDays: number;
}

export const FREE_ALLOWANCE: Record<AllowanceKind, AllowanceRule> = {
  ai: { limit: 5, periodDays: 1 },
  conversation: { limit: 1, periodDays: 1 },
  story: { limit: 1, periodDays: 1 },
  transcription: { limit: 1, periodDays: 7 },
};

/** The longest audio or video the free plan transcribes. */
export const FREE_TRANSCRIPTION_MAX_SECONDS = 180;

/** Chapters of one story that come with the story itself. A never-ending
    story would otherwise be unlimited AI behind a single daily story, so each
    chapter after these takes one action from the `ai` pool. As many as a
    multi-chapter story has, so only never-ending stories reach the limit. */
export const FREE_STORY_CHAPTERS = 5;

/** Whether the chapter that follows `chaptersSoFar` comes out of the `ai` pool. */
export const storyChapterNeedsAI = (chaptersSoFar: number): boolean =>
  chaptersSoFar >= FREE_STORY_CHAPTERS;

export interface UsageEntry {
  kind: AllowanceKind;
  /** Epoch millis. */
  at: number;
}

/** Local midnight where the window that counts `kind` at `now` begins. */
export const windowStart = (kind: AllowanceKind, now: number): number =>
  addLocalDays(now, -(FREE_ALLOWANCE[kind].periodDays - 1));

const timesInWindow = (entries: UsageEntry[], kind: AllowanceKind, now: number): number[] => {
  const from = windowStart(kind, now);
  return entries
    .filter((e) => e.kind === kind && e.at >= from)
    .map((e) => e.at)
    .sort((a, b) => a - b);
};

export const usedCount = (entries: UsageEntry[], kind: AllowanceKind, now: number): number =>
  timesInWindow(entries, kind, now).length;

export const remainingCount = (entries: UsageEntry[], kind: AllowanceKind, now: number): number =>
  Math.max(0, FREE_ALLOWANCE[kind].limit - usedCount(entries, kind, now));

/** When one more free use becomes available: `now` if one is left already;
    otherwise the local midnight at which enough of the oldest uses have left
    the window. Each use leaves it `periodDays` days after the day it was made. */
export const nextFreeAt = (entries: UsageEntry[], kind: AllowanceKind, now: number): number => {
  const { limit, periodDays } = FREE_ALLOWANCE[kind];
  const times = timesInWindow(entries, kind, now);
  if (times.length < limit) return now;
  /* Uses must drop to limit − 1, so every one up to this index has to go. */
  return addLocalDays(times[times.length - limit], periodDays);
};

const LONGEST_PERIOD = Math.max(...ALLOWANCE_KINDS.map((k) => FREE_ALLOWANCE[k].periodDays));

/** Drops what no window can count any more, so the log stays small. */
export const pruneUsage = (entries: UsageEntry[], now: number): UsageEntry[] => {
  const from = addLocalDays(now, -(LONGEST_PERIOD - 1));
  return entries.filter((e) => e.at >= from);
};

export const isAllowanceKind = (value: unknown): value is AllowanceKind =>
  typeof value === 'string' && (ALLOWANCE_KINDS as string[]).includes(value);
