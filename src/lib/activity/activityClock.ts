/* Counting time in the app, the honest way: only while the tab is in front
   AND someone is using it. Two minutes without a click, key, scroll or touch
   and the clock stops — unless audio or speech is playing (a listening
   exercise is used without touching anything). Time is booked to the area of
   the page it was spent on and to the day it was spent on.

   Pure: the hook feeds it ticks; a test feeds it a fake clock. Time is kept in
   milliseconds and handed out in whole seconds, the remainder carried over. */
import { dayKey, type ActivityArea } from './model';

/** No input for this long and the time stops counting. */
export const IDLE_LIMIT_MS = 2 * 60_000;

/** How often the hook ticks. */
export const TICK_MS = 15_000;

/** The most one tick may count. A longer gap means the computer slept or the
    tab was frozen — that time was not spent here. */
export const MAX_TICK_GAP_MS = TICK_MS * 2;

export interface ClockReading {
  now: number;
  /** The tab is in front. */
  visible: boolean;
  /** The last click, key, scroll or touch. */
  lastInputAt: number;
  /** Audio, video or speech is playing. */
  mediaPlaying: boolean;
  area: ActivityArea;
}

/** Time not handed out yet: day → area → milliseconds. */
export type PendingTime = Record<string, Partial<Record<ActivityArea, number>>>;

export interface ActivityClockState {
  /** The last tick, or null when paused (hidden, just started). */
  lastTickAt: number | null;
  pending: PendingTime;
}

export const initialClockState = (): ActivityClockState => ({ lastTickAt: null, pending: {} });

const add = (pending: PendingTime, day: string, area: ActivityArea, ms: number): PendingTime => {
  if (ms <= 0) return pending;
  const forDay = pending[day] ?? {};
  return { ...pending, [day]: { ...forDay, [area]: (forDay[area] ?? 0) + ms } };
};

/** Book the time since the last tick, as far as it counts. */
export const tick = (state: ActivityClockState, reading: ClockReading): ActivityClockState => {
  const { now } = reading;
  if (state.lastTickAt === null || now <= state.lastTickAt) {
    return { ...state, lastTickAt: now };
  }
  const from = Math.max(state.lastTickAt, now - MAX_TICK_GAP_MS);
  /* In use until the idle limit after the last input, or all along while
     something plays. */
  const until = reading.mediaPlaying ? now : Math.min(now, reading.lastInputAt + IDLE_LIMIT_MS);
  const counted = reading.visible ? Math.max(0, until - from) : 0;
  return { lastTickAt: now, pending: add(state.pending, dayKey(now), reading.area, counted) };
};

/** Book up to now, then stop until the next tick (the tab was hidden). */
export const pause = (state: ActivityClockState, reading: ClockReading): ActivityClockState => ({
  ...tick(state, reading),
  lastTickAt: null,
});

/** Whole seconds per day and area, ready to save. */
export type DrainedTime = Record<string, Partial<Record<ActivityArea, number>>>;

/** Hand out the whole seconds; keep the leftover milliseconds. */
export const drain = (state: ActivityClockState): [ActivityClockState, DrainedTime] => {
  const out: DrainedTime = {};
  const kept: PendingTime = {};
  for (const [day, areas] of Object.entries(state.pending)) {
    for (const [area, ms] of Object.entries(areas) as [ActivityArea, number][]) {
      const seconds = Math.floor(ms / 1000);
      if (seconds > 0) out[day] = { ...out[day], [area]: seconds };
      const rest = ms - seconds * 1000;
      if (rest > 0) kept[day] = { ...kept[day], [area]: rest };
    }
  }
  return [{ ...state, pending: kept }, out];
};

/** Put seconds that could not be saved back, to try again later. */
export const restore = (state: ActivityClockState, time: DrainedTime): ActivityClockState => {
  let pending = state.pending;
  for (const [day, areas] of Object.entries(time)) {
    for (const [area, seconds] of Object.entries(areas) as [ActivityArea, number][]) {
      pending = add(pending, day, area, seconds * 1000);
    }
  }
  return { ...state, pending };
};

export const isEmpty = (time: DrainedTime): boolean => Object.keys(time).length === 0;
