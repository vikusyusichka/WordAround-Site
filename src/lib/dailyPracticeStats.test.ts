import { beforeEach, describe, expect, it } from 'vitest';

import { accountKey } from '@/lib/accountScope';
import {
  clearPracticeStats,
  currentStreak,
  dailyProgress,
  defaultGoal,
  fetchAllEntries,
  recordPractice,
  startOfDay,
  totalToday,
  totalTodayDisplay,
} from './dailyPracticeStats';

beforeEach(() => clearPracticeStats());

describe('defaultGoal', () => {
  it('is 15 minutes for time skills and 200 words for writing', () => {
    expect(defaultGoal('speaking')).toBe(15);
    expect(defaultGoal('listening')).toBe(15);
    expect(defaultGoal('reading')).toBe(15);
    expect(defaultGoal('writing')).toBe(200);
  });
});

describe('recordPractice', () => {
  it('accumulates per skill and keeps skills separate', () => {
    recordPractice({ skill: 'speaking', value: 60 });
    recordPractice({ skill: 'speaking', value: 30 });
    recordPractice({ skill: 'reading', value: 120 });

    expect(totalToday('speaking')).toBe(90);
    expect(totalToday('reading')).toBe(120);
    expect(totalToday('writing')).toBe(0);
  });

  it('drops non-positive and non-finite values (safe from cleanup paths)', () => {
    recordPractice({ skill: 'speaking', value: 0 });
    recordPractice({ skill: 'speaking', value: -30 });
    recordPractice({ skill: 'speaking', value: Number.NaN });
    expect(fetchAllEntries()).toHaveLength(0);
  });

  it('stamps the entry with the start of the local day and keeps metadata', () => {
    recordPractice({ skill: 'listening', value: 45, sourceModeID: 'from-text', sessionId: 's1' });
    const [entry] = fetchAllEntries();
    expect(entry.date).toBe(startOfDay());
    expect(entry.sourceModeID).toBe('from-text');
    expect(entry.sessionId).toBe('s1');
    expect(entry.value).toBe(45);
  });

  it('ignores entries stamped on other days when totalling today', () => {
    recordPractice({ skill: 'speaking', value: 300 });
    // Backdate the stored entry by two days.
    const raw = JSON.parse(localStorage.getItem(accountKey('wa.dailyPracticeStats')) ?? '[]');
    raw[0].date = startOfDay() - 2 * 24 * 60 * 60 * 1000;
    localStorage.setItem(accountKey('wa.dailyPracticeStats'), JSON.stringify(raw));

    expect(totalToday('speaking')).toBe(0);
    expect(fetchAllEntries()).toHaveLength(1); // history is kept, not deleted
  });
});

describe('recordPractice with a sessionId', () => {
  /* A listening session reports its running elapsed total, so finishing the
     same session twice must leave the latest number, not the sum. */
  it('supersedes an earlier entry for the same session', () => {
    recordPractice({ skill: 'listening', value: 60, sessionId: 's1' });
    recordPractice({ skill: 'listening', value: 150, sessionId: 's1' });
    expect(totalToday('listening')).toBe(150);
  });

  it('keeps different sessions apart', () => {
    recordPractice({ skill: 'listening', value: 60, sessionId: 's1' });
    recordPractice({ skill: 'listening', value: 90, sessionId: 's2' });
    expect(totalToday('listening')).toBe(150);
  });

  it('does not let one skill supersede another that shares an id', () => {
    recordPractice({ skill: 'listening', value: 60, sessionId: 'shared' });
    recordPractice({ skill: 'reading', value: 90, sessionId: 'shared' });
    expect(totalToday('listening')).toBe(60);
    expect(totalToday('reading')).toBe(90);
  });

  it('still appends when no sessionId is given', () => {
    recordPractice({ skill: 'writing', value: 40 });
    recordPractice({ skill: 'writing', value: 60 });
    expect(totalToday('writing')).toBe(100);
  });
});

describe('totalTodayDisplay', () => {
  it('floors seconds to whole minutes for time skills', () => {
    recordPractice({ skill: 'speaking', value: 59 });
    expect(totalTodayDisplay('speaking')).toBe(0); // honest: not a full minute yet
    recordPractice({ skill: 'speaking', value: 1 });
    expect(totalTodayDisplay('speaking')).toBe(1);
    recordPractice({ skill: 'speaking', value: 119 });
    expect(totalTodayDisplay('speaking')).toBe(2);
  });

  it('passes words through unchanged for writing', () => {
    recordPractice({ skill: 'writing', value: 150 });
    expect(totalTodayDisplay('writing')).toBe(150);
  });
});

describe('dailyProgress', () => {
  it('reports current/goal/remaining and a 0…1 progress', () => {
    recordPractice({ skill: 'reading', value: 6 * 60 }); // 6 minutes
    const p = dailyProgress('reading');
    expect(p).toMatchObject({ current: 6, goal: 15, unit: 'minutes', remaining: 9 });
    expect(p.progress).toBeCloseTo(0.4);
  });

  it('clamps progress at 1 and remaining at 0 when the goal is beaten', () => {
    recordPractice({ skill: 'speaking', value: 40 * 60 });
    const p = dailyProgress('speaking');
    expect(p.current).toBe(40);
    expect(p.progress).toBe(1);
    expect(p.remaining).toBe(0);
  });

  it('is all-zero on a fresh day', () => {
    expect(dailyProgress('writing')).toMatchObject({
      current: 0, goal: 200, progress: 0, unit: 'words', remaining: 200,
    });
  });
});

/* Past days can't be produced through recordPractice (it always stamps today),
   so the streak tests seed the log the way the app stores it. */
const seedPracticeDays = (daysAgo: number[]) => {
  const entries = daysAgo.map((offset, index) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    d.setHours(0, 0, 0, 0);
    return {
      id: `seed-${index}`,
      skill: 'reading' as const,
      date: d.getTime(),
      createdAt: d.getTime(),
      value: 60,
    };
  });
  localStorage.setItem(accountKey('wa.dailyPracticeStats'), JSON.stringify(entries));
};

describe('currentStreak', () => {
  it('is zero with no practice at all', () => {
    expect(currentStreak()).toBe(0);
  });

  it('counts consecutive days ending today', () => {
    seedPracticeDays([0, 1, 2]);
    expect(currentStreak()).toBe(3);
  });

  it("keeps yesterday's streak alive before today is practised", () => {
    seedPracticeDays([1, 2]);
    expect(currentStreak()).toBe(2);
  });

  it('stops at the first missed day', () => {
    seedPracticeDays([0, 2, 3]);
    expect(currentStreak()).toBe(1);
  });

  it('is zero once a whole day has been missed', () => {
    seedPracticeDays([2, 3]);
    expect(currentStreak()).toBe(0);
  });

  it('counts a day once however much was practised on it', () => {
    seedPracticeDays([0, 0, 1]);
    expect(currentStreak()).toBe(2);
  });
});

describe('dailyProgress with a chosen goal', () => {
  it("uses the learner's target instead of the built-in one", () => {
    recordPractice({ skill: 'speaking', value: 15 * 60 });
    const p = dailyProgress('speaking', new Date(), 30);
    expect(p).toMatchObject({ current: 15, goal: 30, remaining: 15 });
    expect(p.progress).toBeCloseTo(0.5);
  });

  it('ignores a nonsense target and falls back to the default', () => {
    expect(dailyProgress('reading', new Date(), 0).goal).toBe(15);
    expect(dailyProgress('reading', new Date(), -5).goal).toBe(15);
    expect(dailyProgress('reading', new Date(), Number.NaN).goal).toBe(15);
  });
});
