import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addLocalDays, localDaysBetween, shiftByLocalDays, startOfLocalDay } from '@/lib/localDay';
import { reviewForecast } from '@/lib/grammarReviewFormat';
import { msUntilNextWeekly } from '@/lib/webNotifications';
import type { GrammarReviewItem } from '@/lib/models';

/* Kyiv springs forward on 29 March 2026 (03:00 → 04:00), so that local day
   is 23 hours long — exactly the case fixed-length day maths gets wrong. */
const ORIGINAL_TZ = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Kyiv';
});
afterAll(() => {
  process.env.TZ = ORIGINAL_TZ;
});

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe('localDay', () => {
  it('startOfLocalDay is local midnight', () => {
    expect(startOfLocalDay(local(2026, 3, 29, 15, 30))).toBe(local(2026, 3, 29));
  });

  it('addLocalDays steps calendar days across a DST change', () => {
    expect(addLocalDays(local(2026, 3, 28, 10), 1)).toBe(local(2026, 3, 29));
    expect(addLocalDays(local(2026, 3, 30, 10), -1)).toBe(local(2026, 3, 29));
    expect(addLocalDays(local(2026, 3, 28), 2)).toBe(local(2026, 3, 30));
  });

  it('shiftByLocalDays keeps the wall-clock time', () => {
    expect(new Date(shiftByLocalDays(local(2026, 3, 28, 9), 2)).getHours()).toBe(9);
  });

  it('localDaysBetween counts calendar days, not 24-hour blocks', () => {
    expect(localDaysBetween(local(2026, 3, 29, 0, 10), local(2026, 3, 30, 0, 30))).toBe(1);
    expect(localDaysBetween(local(2026, 3, 30), local(2026, 3, 28))).toBe(-2);
    expect(localDaysBetween(local(2026, 3, 29, 1), local(2026, 3, 29, 23))).toBe(0);
  });
});

describe('DST regressions', () => {
  it('reviewForecast puts a card due just after midnight on its own day', () => {
    const now = local(2026, 3, 29, 0, 10);
    const item = { dueAt: local(2026, 3, 30, 0, 30) } as GrammarReviewItem;
    expect(reviewForecast([item], now)).toEqual([0, 1, 0, 0, 0, 0, 0]);
  });

  it('msUntilNextWeekly lands on the asked wall-clock time after a DST change', () => {
    const now = new Date(local(2026, 3, 27, 12)); // Friday
    const ms = msUntilNextWeekly(0, { hour: 9, minute: 0 }, now); // Sunday 09:00
    const fires = new Date(now.getTime() + ms);
    expect(fires.getDay()).toBe(0);
    expect(fires.getHours()).toBe(9);
  });
});
