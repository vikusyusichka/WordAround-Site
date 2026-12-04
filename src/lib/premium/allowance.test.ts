import { describe, expect, it } from 'vitest';

import {
  FREE_ALLOWANCE,
  nextFreeAt,
  pruneUsage,
  remainingCount,
  storyChapterNeedsAI,
  usedCount,
  windowStart,
  type UsageEntry,
} from '@/lib/premium/allowance';

/* Local wall-clock times, so the tests mean the same in any time zone. */
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour, 0, 0).getTime();
const midnight = (day: number) => new Date(2026, 11, day, 0, 0, 0).getTime();
const uses = (kind: UsageEntry['kind'], ...times: number[]): UsageEntry[] =>
  times.map((t) => ({ kind, at: t }));

describe('free plan', () => {
  it('gives 5 AI actions a day, 1 conversation, 1 story, 1 transcription a week', () => {
    expect(FREE_ALLOWANCE).toEqual({
      ai: { limit: 5, periodDays: 1 },
      conversation: { limit: 1, periodDays: 1 },
      story: { limit: 1, periodDays: 1 },
      transcription: { limit: 1, periodDays: 7 },
    });
  });

  it('gives a story its first five chapters, then counts each next one as an AI action', () => {
    /* chaptersSoFar → is the chapter after it paid for? Chapter 6 is the first. */
    expect([1, 2, 3, 4].map(storyChapterNeedsAI)).toEqual([false, false, false, false]);
    expect(storyChapterNeedsAI(5)).toBe(true);
    expect(storyChapterNeedsAI(12)).toBe(true);
  });
});

describe('windowStart', () => {
  it('is today’s midnight for daily allowances', () => {
    expect(windowStart('ai', at(10, 18))).toBe(midnight(10));
  });

  it('reaches back to six days before today for the weekly one', () => {
    expect(windowStart('transcription', at(10, 18))).toBe(midnight(4));
  });
});

describe('usedCount / remainingCount', () => {
  it('counts only today for daily allowances', () => {
    const entries = uses('ai', at(9, 23), at(10, 1), at(10, 9));
    expect(usedCount(entries, 'ai', at(10, 12))).toBe(2);
    expect(remainingCount(entries, 'ai', at(10, 12))).toBe(3);
  });

  it('starts every day fresh', () => {
    const entries = uses('ai', at(9, 8), at(9, 9), at(9, 10), at(9, 11), at(9, 12));
    expect(remainingCount(entries, 'ai', at(9, 20))).toBe(0);
    expect(remainingCount(entries, 'ai', at(10, 0))).toBe(5);
  });

  it('keeps each kind separate', () => {
    const entries = [...uses('conversation', at(10, 9)), ...uses('ai', at(10, 9))];
    expect(remainingCount(entries, 'conversation', at(10, 12))).toBe(0);
    expect(remainingCount(entries, 'story', at(10, 12))).toBe(1);
    expect(remainingCount(entries, 'ai', at(10, 12))).toBe(4);
  });

  it('never goes below zero after more uses than the limit (Premium switched off)', () => {
    const entries = uses('story', at(10, 9), at(10, 10), at(10, 11));
    expect(remainingCount(entries, 'story', at(10, 12))).toBe(0);
  });

  it('counts a transcription for seven calendar days', () => {
    const entries = uses('transcription', at(3, 15));
    expect(remainingCount(entries, 'transcription', at(9, 23))).toBe(0);
    expect(remainingCount(entries, 'transcription', at(10, 0))).toBe(1);
  });
});

describe('nextFreeAt', () => {
  it('is now while something is left', () => {
    expect(nextFreeAt(uses('ai', at(10, 9)), 'ai', at(10, 12))).toBe(at(10, 12));
  });

  it('is tomorrow’s midnight once today’s are used up', () => {
    const entries = uses('ai', at(10, 8), at(10, 9), at(10, 10), at(10, 11), at(10, 12));
    expect(nextFreeAt(entries, 'ai', at(10, 13))).toBe(midnight(11));
  });

  it('is a week after the day of the transcription', () => {
    expect(nextFreeAt(uses('transcription', at(3, 15)), 'transcription', at(5, 9))).toBe(
      midnight(10),
    );
  });

  it('waits for the newest use when there are more than the limit', () => {
    const entries = uses('transcription', at(3, 15), at(6, 10));
    expect(nextFreeAt(entries, 'transcription', at(7, 9))).toBe(midnight(13));
  });
});

describe('pruneUsage', () => {
  it('keeps the last seven days and drops older entries', () => {
    const entries = uses('ai', at(2, 23), at(3, 0), at(10, 9));
    expect(pruneUsage(entries, at(9, 12)).map((e) => e.at)).toEqual([at(3, 0), at(10, 9)]);
  });
});
