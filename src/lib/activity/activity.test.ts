import { describe, expect, it } from 'vitest';

import {
  drain,
  IDLE_LIMIT_MS,
  initialClockState,
  MAX_TICK_GAP_MS,
  pause,
  restore,
  tick,
  TICK_MS,
  type ActivityClockState,
  type ClockReading,
} from './activityClock';
import {
  activityDayFrom,
  activityEventFrom,
  areaForPath,
  buildActivityEvent,
  dayKey,
  lastDays,
  withoutReplaced,
} from './model';

const T0 = new Date(2026, 11, 3, 10, 0, 0).getTime();

const reading = (over: Partial<ClockReading> = {}): ClockReading => ({
  now: T0,
  visible: true,
  lastInputAt: T0,
  mediaPlaying: false,
  area: 'cards',
  ...over,
});

/** Tick every TICK_MS from `from` to `to`, with the given reading. */
const run = (
  state: ActivityClockState,
  from: number,
  to: number,
  over: Partial<ClockReading> = {},
): ActivityClockState => {
  let s = state;
  for (let now = from; now <= to; now += TICK_MS) s = tick(s, reading({ ...over, now }));
  return s;
};

const seconds = (state: ActivityClockState) => drain(state)[1];

describe('activity clock', () => {
  it('counts time in use, booked to the page’s area and day', () => {
    let s = tick(initialClockState(), reading());
    s = run(s, T0 + TICK_MS, T0 + 60_000, { lastInputAt: T0 + 50_000 });
    expect(seconds(s)).toEqual({ '2026-12-03': { cards: 60 } });
  });

  it('stops two minutes after the last input', () => {
    let s = tick(initialClockState(), reading());
    s = run(s, T0 + TICK_MS, T0 + 10 * 60_000, { lastInputAt: T0 });
    expect(seconds(s)['2026-12-03'].cards).toBe(IDLE_LIMIT_MS / 1000);
  });

  it('keeps counting while audio or speech plays', () => {
    let s = tick(initialClockState(), reading());
    s = run(s, T0 + TICK_MS, T0 + 5 * 60_000, { lastInputAt: T0, mediaPlaying: true, area: 'listening' });
    expect(seconds(s)['2026-12-03'].listening).toBe(300);
  });

  it('counts nothing while the tab is hidden, or across a sleep', () => {
    let s = tick(initialClockState(), reading());
    s = run(s, T0 + TICK_MS, T0 + 60_000, { visible: false, lastInputAt: T0 + 60_000 });
    expect(seconds(s)).toEqual({});

    /* An hour asleep, then a click on waking: at most one tick gap counts. */
    let t = tick(initialClockState(), reading());
    t = tick(t, reading({ now: T0 + 3_600_000, lastInputAt: T0 + 3_600_000 }));
    expect(seconds(t)['2026-12-03'].cards).toBe(MAX_TICK_GAP_MS / 1000);
  });

  it('pausing books up to now and the next tick starts afresh', () => {
    let s = tick(initialClockState(), reading());
    s = pause(s, reading({ now: T0 + 10_000 }));
    expect(s.lastTickAt).toBeNull();
    s = tick(s, reading({ now: T0 + 600_000, lastInputAt: T0 + 600_000 }));
    expect(seconds(s)['2026-12-03'].cards).toBe(10);
  });

  it('hands out whole seconds and keeps the rest; restores what failed to save', () => {
    let s = tick(initialClockState(), reading());
    s = tick(s, reading({ now: T0 + 2_500 }));
    const [left, out] = drain(s);
    expect(out).toEqual({ '2026-12-03': { cards: 2 } });
    expect(left.pending['2026-12-03'].cards).toBe(500);
    const back = restore(left, out);
    expect(back.pending['2026-12-03'].cards).toBe(2_500);
  });

  it('time after midnight goes to the new day', () => {
    const late = new Date(2026, 11, 3, 23, 59, 50).getTime();
    let s = tick(initialClockState(), reading({ now: late, lastInputAt: late }));
    s = tick(s, reading({ now: late + 15_000, lastInputAt: late }));
    expect(Object.keys(seconds(s))).toEqual(['2026-12-04']);
  });
});

describe('activity records', () => {
  it('knows the area of a page', () => {
    expect(areaForPath('/sets/abc/memorize')).toBe('cards');
    expect(areaForPath('/s/abc')).toBe('cards');
    expect(areaForPath('/practice/speaking/debate')).toBe('speaking');
    expect(areaForPath('/practice/writing/essays')).toBe('writing');
    expect(areaForPath('/notes/t1/n1/quiz')).toBe('grammar');
    expect(areaForPath('/exams/ielts')).toBe('exams');
    expect(areaForPath('/t/xyz')).toBe('exams');
    expect(areaForPath('/stats')).toBe('other');
    expect(areaForPath('/home')).toBe('other');
  });

  it('builds an event: duration from the start, percent from the marks', () => {
    const e = buildActivityEvent(
      { kind: 'setTest', refId: 's1', title: '  Animals ', startedAt: T0, correct: 3, total: 4 },
      'e1',
      T0 + 95_400,
    );
    expect(e).toEqual({
      id: 'e1',
      kind: 'setTest',
      refId: 's1',
      title: 'Animals',
      startedAt: T0,
      durationSec: 95,
      day: '2026-12-03',
      createdAt: T0 + 95_400,
      correct: 3,
      total: 4,
      percent: 75,
    });
  });

  it('a reported duration counts back the start; bad numbers are dropped', () => {
    const e = buildActivityEvent(
      { kind: 'listening', durationSec: 120, percent: Number.NaN, words: -3 },
      'e2',
      T0,
    );
    expect(e.startedAt).toBe(T0 - 120_000);
    expect(e.durationSec).toBe(120);
    expect('percent' in e).toBe(false);
    expect('words' in e).toBe(false);
  });

  it('reads back what it stores, and refuses what isn’t an event', () => {
    const e = buildActivityEvent({ kind: 'exam', band: 6.5, passed: true, mode: 'ielts' }, 'e3', T0);
    const { id, ...stored } = e;
    expect(activityEventFrom(id, stored)).toEqual(e);
    expect(activityEventFrom('x', { kind: 'nope' })).toBeNull();
  });

  it('a record that replaces an earlier one hides it, also down a chain', () => {
    const first = buildActivityEvent({ kind: 'essay', percent: 84, words: 120 }, 'a', T0);
    const second = buildActivityEvent({ kind: 'essay', percent: 90, words: 140, replaces: 'a' }, 'b', T0 + 1);
    const third = buildActivityEvent({ kind: 'essay', percent: 96, words: 150, replaces: 'b' }, 'c', T0 + 2);
    const other = buildActivityEvent({ kind: 'reading', percent: 70 }, 'd', T0);
    const { id, ...stored } = third;
    expect(activityEventFrom(id, stored)?.replaces).toBe('b');
    expect(withoutReplaced([first, other, second, third]).map((e) => e.id)).toEqual(['d', 'c']);
    expect(withoutReplaced([first, other]).map((e) => e.id)).toEqual(['a', 'd']);
  });

  it('reads a day, ignoring unknown areas', () => {
    expect(activityDayFrom('2026-12-03', { activeSec: 90, areas: { cards: 60, moon: 5 }, exercises: 2 })).toEqual({
      day: '2026-12-03',
      activeSec: 90,
      areas: { cards: 60 },
      exercises: 2,
      words: 0,
    });
  });

  it('lists the last days, oldest first', () => {
    expect(lastDays(3, T0)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(dayKey(new Date(2027, 0, 1, 0, 0, 1))).toBe('2027-01-01');
  });
});
