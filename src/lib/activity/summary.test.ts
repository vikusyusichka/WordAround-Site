import { describe, expect, it } from 'vitest';

import type { ActivityDay, ActivityEvent } from './model';
import { eventsByDay, rangeBounds, summarizeActivity } from './summary';

const NOW = new Date(2026, 11, 3, 15, 0, 0).getTime();
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0, 0).getTime();

let n = 0;
const event = (over: Partial<ActivityEvent> & Pick<ActivityEvent, 'kind' | 'day'>): ActivityEvent => {
  n += 1;
  const startedAt = over.startedAt ?? at(Number(over.day.slice(-2)), 10 + n);
  return { id: `e${n}`, durationSec: 60, createdAt: startedAt + 60_000, startedAt, ...over };
};

const day = (key: string, activeSec: number, areas: ActivityDay['areas']): ActivityDay => ({
  day: key,
  activeSec,
  areas,
  exercises: 0,
  words: 0,
});

describe('activity summary', () => {
  it('bounds a period by local days', () => {
    const week = rangeBounds('week', NOW);
    expect(week.days).toHaveLength(7);
    expect(week.fromDay).toBe('2026-11-27');
    expect(week.toDay).toBe('2026-12-03');
    expect(week.fromMs).toBe(new Date(2026, 10, 27).getTime());
    expect(week.toMs).toBe(new Date(2026, 11, 4).getTime());
    expect(rangeBounds('today', NOW).days).toEqual(['2026-12-03']);
  });

  it('adds up time, exercises, words and the average mark', () => {
    const { days } = rangeBounds('week', NOW);
    const summary = summarizeActivity(
      days,
      [
        day('2026-12-01', 600, { cards: 400, reading: 200 }),
        day('2026-12-03', 300, { cards: 100, speaking: 200 }),
        day('2026-11-01', 9999, { other: 9999 }), // outside the week
      ],
      [
        event({ kind: 'setTest', day: '2026-12-01', refId: 's1', title: 'Old name', percent: 60 }),
        event({ kind: 'essay', day: '2026-12-03', percent: 90, words: 250 }),
        event({ kind: 'speaking', day: '2026-12-03' }),
      ],
    );
    expect(summary).toMatchObject({
      activeSec: 900,
      exercises: 3,
      words: 250,
      averagePercent: 75,
      activeDays: 2,
    });
    expect(summary.areas).toEqual([
      { area: 'cards', seconds: 500 },
      { area: 'reading', seconds: 200 },
      { area: 'speaking', seconds: 200 },
    ]);
    expect(summary.perDay.find((d) => d.day === '2026-12-03')).toEqual({
      day: '2026-12-03',
      activeSec: 300,
      exercises: 2,
    });
  });

  it('counts how often each set was practised, and its best test', () => {
    const { days } = rangeBounds('week', NOW);
    const summary = summarizeActivity(days, [], [
      event({ kind: 'flashcards', day: '2026-12-01', refId: 's1', title: 'Old name' }),
      event({ kind: 'setTest', day: '2026-12-02', refId: 's1', title: 'Old name', percent: 70 }),
      event({ kind: 'setTest', day: '2026-12-03', refId: 's1', title: 'Animals', percent: 85 }),
      event({ kind: 'memorize', day: '2026-12-03', refId: 's2', title: 'Food' }),
      event({ kind: 'customTest', day: '2026-12-03', refId: 't1', title: 'Not a set' }),
    ]);
    expect(summary.sets.map((s) => [s.refId, s.title, s.count, s.bestTestPercent])).toEqual([
      ['s1', 'Animals', 3, 85],
      ['s2', 'Food', 1, null],
    ]);
    expect(summary.sets[0].byKind).toEqual({ flashcards: 1, setTest: 2 });
  });

  it('nothing done reads as zeros, not gaps', () => {
    const { days } = rangeBounds('month', NOW);
    const summary = summarizeActivity(days, [], []);
    expect(summary.perDay).toHaveLength(30);
    expect(summary).toMatchObject({ activeSec: 0, exercises: 0, averagePercent: null, activeDays: 0 });
    expect(eventsByDay(summary.perDay, [])).toEqual([]);
  });

  it('lists the days with something in them, newest first', () => {
    const { days } = rangeBounds('week', NOW);
    const events = [
      event({ kind: 'flashcards', day: '2026-12-01', startedAt: at(1, 9) }),
      event({ kind: 'memorize', day: '2026-12-01', startedAt: at(1, 18) }),
    ];
    const summary = summarizeActivity(days, [day('2026-12-02', 120, { other: 120 })], events);
    const listed = eventsByDay(summary.perDay, events);
    expect(listed.map((d) => d.day.day)).toEqual(['2026-12-02', '2026-12-01']);
    expect(listed[1].events.map((e) => e.kind)).toEqual(['memorize', 'flashcards']);
  });
});
