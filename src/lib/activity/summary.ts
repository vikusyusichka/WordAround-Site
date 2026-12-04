/* Turning the raw log into what the stats page shows: totals for a period,
   time per day, time per area, the sets practised and how often. Pure, so a
   teacher's view of a student can use the very same numbers. */
import { addLocalDays } from '@/lib/localDay';

import {
  ACTIVITY_AREAS,
  dayStart,
  lastDays,
  SET_KINDS,
  type ActivityArea,
  type ActivityDay,
  type ActivityEvent,
  type ActivityKind,
} from './model';

export type ActivityRange = 'today' | 'week' | 'month';

export const ACTIVITY_RANGES: ActivityRange[] = ['today', 'week', 'month'];

const RANGE_DAYS: Record<ActivityRange, number> = { today: 1, week: 7, month: 30 };

export const isActivityRange = (value: unknown): value is ActivityRange =>
  ACTIVITY_RANGES.includes(value as ActivityRange);

export interface RangeBounds {
  /** Every day in the period, oldest first (YYYY-MM-DD). */
  days: string[];
  fromDay: string;
  toDay: string;
  /** Local midnight starting the first day. */
  fromMs: number;
  /** Local midnight after the last day. */
  toMs: number;
}

export const rangeBounds = (range: ActivityRange, now: number = Date.now()): RangeBounds => {
  const days = lastDays(RANGE_DAYS[range], now);
  const fromDay = days[0];
  const toDay = days[days.length - 1];
  return { days, fromDay, toDay, fromMs: dayStart(fromDay), toMs: addLocalDays(dayStart(toDay), 1) };
};

export interface DayTotal {
  day: string;
  activeSec: number;
  exercises: number;
}

export interface SetPractice {
  refId: string;
  title: string;
  /** Times practised in the period, every way together. */
  count: number;
  byKind: Partial<Record<ActivityKind, number>>;
  /** Best mark on a Test of this set, if one was taken. */
  bestTestPercent: number | null;
  lastAt: number;
}

export interface ActivitySummary {
  activeSec: number;
  exercises: number;
  words: number;
  /** Mean percent over the exercises that have one. */
  averagePercent: number | null;
  /** Days with any time or exercise. */
  activeDays: number;
  perDay: DayTotal[];
  /** Areas with time, most first. */
  areas: { area: ActivityArea; seconds: number }[];
  /** Sets practised, most often first. */
  sets: SetPractice[];
}

export const summarizeActivity = (
  days: string[],
  dayDocs: ActivityDay[],
  events: ActivityEvent[],
): ActivitySummary => {
  const inPeriod = new Set(days);
  const docByDay = new Map(dayDocs.filter((d) => inPeriod.has(d.day)).map((d) => [d.day, d]));
  const counted = events.filter((e) => inPeriod.has(e.day));

  const perDay = days.map((day) => ({
    day,
    activeSec: docByDay.get(day)?.activeSec ?? 0,
    exercises: counted.filter((e) => e.day === day).length,
  }));

  const areaTotals = new Map<ActivityArea, number>();
  for (const doc of docByDay.values()) {
    for (const area of ACTIVITY_AREAS) {
      const seconds = doc.areas[area] ?? 0;
      if (seconds > 0) areaTotals.set(area, (areaTotals.get(area) ?? 0) + seconds);
    }
  }

  const percents = counted.flatMap((e) => (e.percent === undefined ? [] : [e.percent]));

  const sets = new Map<string, SetPractice>();
  for (const e of counted) {
    if (!e.refId || !SET_KINDS.includes(e.kind)) continue;
    const entry = sets.get(e.refId) ?? {
      refId: e.refId,
      title: e.title ?? '',
      count: 0,
      byKind: {},
      bestTestPercent: null,
      lastAt: 0,
    };
    entry.count += 1;
    entry.byKind[e.kind] = (entry.byKind[e.kind] ?? 0) + 1;
    if (e.kind === 'setTest' && e.percent !== undefined) {
      entry.bestTestPercent = Math.max(entry.bestTestPercent ?? 0, e.percent);
    }
    if (e.createdAt >= entry.lastAt) {
      entry.lastAt = e.createdAt;
      /* The newest title wins: a set renamed since reads as it is now. */
      if (e.title) entry.title = e.title;
    }
    sets.set(e.refId, entry);
  }

  return {
    activeSec: perDay.reduce((sum, d) => sum + d.activeSec, 0),
    exercises: counted.length,
    words: counted.reduce((sum, e) => sum + (e.words ?? 0), 0),
    averagePercent:
      percents.length === 0 ? null : Math.round(percents.reduce((a, b) => a + b, 0) / percents.length),
    activeDays: perDay.filter((d) => d.activeSec > 0 || d.exercises > 0).length,
    perDay,
    areas: [...areaTotals.entries()]
      .map(([area, seconds]) => ({ area, seconds }))
      .sort((a, b) => b.seconds - a.seconds),
    sets: [...sets.values()].sort((a, b) => b.count - a.count || b.lastAt - a.lastAt),
  };
};

/** The period's days that have anything to list, newest first, each with
    its exercises newest first. */
export const eventsByDay = (
  perDay: DayTotal[],
  events: ActivityEvent[],
): { day: DayTotal; events: ActivityEvent[] }[] =>
  [...perDay]
    .reverse()
    .filter((d) => d.activeSec > 0 || d.exercises > 0)
    .map((day) => ({
      day,
      events: events.filter((e) => e.day === day.day).sort((a, b) => b.startedAt - a.startedAt),
    }));
