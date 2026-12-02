import { describe, expect, it } from 'vitest';

import { addDays, addMonths, firstDayOfWeek, monthGrid, parseIso, todayIso, toIso } from './calendar';

describe('calendar', () => {
  it('reads and writes ISO dates', () => {
    expect(toIso(2027, 4, 11)).toBe('2027-05-11');
    expect(parseIso('2027-05-11')).toEqual({ year: 2027, monthIndex: 4, day: 11 });
    expect(parseIso('2027-02-30')).toBeNull();
    expect(parseIso('')).toBeNull();
    expect(todayIso(new Date(2026, 11, 2))).toBe('2026-12-02');
  });

  it('moves by days and months across their ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
  });

  it('lays out six weeks starting on the given weekday', () => {
    /* May 2027 starts on a Saturday: Monday-first grid opens on 26 April,
       like the screenshot of the browser calendar. */
    const monday = monthGrid(2027, 4, 1);
    expect(monday).toHaveLength(42);
    expect(monday[0]).toEqual({ iso: '2027-04-26', day: 26, inMonth: false });
    expect(monday[5]).toEqual({ iso: '2027-05-01', day: 1, inMonth: true });
    expect(monday[41]).toEqual({ iso: '2027-06-06', day: 6, inMonth: false });

    const sunday = monthGrid(2027, 4, 0);
    expect(sunday[0].iso).toBe('2027-04-25');
    expect(sunday[6].iso).toBe('2027-05-01');
  });

  it('gives a week start between 0 and 6', () => {
    for (const lang of ['uk', 'en-US', 'de', 'not a tag']) {
      const day = firstDayOfWeek(lang);
      expect(day).toBeGreaterThanOrEqual(0);
      expect(day).toBeLessThanOrEqual(6);
    }
  });
});
