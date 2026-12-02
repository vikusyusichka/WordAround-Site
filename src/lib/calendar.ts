/* Date picker maths, kept pure so it is tested without a DOM. Dates travel as
   ISO "YYYY-MM-DD" strings, the same form <input type="date"> used, so the
   code that stores them (e.g. the exam goal) does not change. Everything is
   in local calendar days — no time zones involved. */

export interface CalendarDay {
  iso: string;
  day: number;
  /** False for the greyed days of the previous / next month. */
  inMonth: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const toIso = (year: number, monthIndex: number, day: number): string =>
  `${year}-${pad(monthIndex + 1)}-${pad(day)}`;

export const todayIso = (now = new Date()): string => toIso(now.getFullYear(), now.getMonth(), now.getDate());

/** { year, monthIndex, day } of an ISO date, or null when it is not one. */
export const parseIso = (iso: string): { year: number; monthIndex: number; day: number } | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, monthIndex, day);
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) return null;
  return { year, monthIndex, day };
};

/** The ISO date `days` days after `iso` (negative goes back). */
export const addDays = (iso: string, days: number): string => {
  const p = parseIso(iso);
  if (!p) return iso;
  const date = new Date(p.year, p.monthIndex, p.day + days);
  return toIso(date.getFullYear(), date.getMonth(), date.getDate());
};

/** The same day `months` months later, clamped to the month's last day
    (31 Jan + 1 month = 28/29 Feb). */
export const addMonths = (iso: string, months: number): string => {
  const p = parseIso(iso);
  if (!p) return iso;
  const first = new Date(p.year, p.monthIndex + months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return toIso(first.getFullYear(), first.getMonth(), Math.min(p.day, last));
};

/** Six full weeks (42 days) covering the month, starting on `firstDay`
    (0 = Sunday, 1 = Monday …), so the grid never changes height. */
export const monthGrid = (year: number, monthIndex: number, firstDay: number): CalendarDay[] => {
  const lead = (new Date(year, monthIndex, 1).getDay() - firstDay + 7) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(year, monthIndex, 1 - lead + i);
    return {
      iso: toIso(date.getFullYear(), date.getMonth(), date.getDate()),
      day: date.getDate(),
      inMonth: date.getMonth() === monthIndex,
    };
  });
};

interface WeekInfo {
  firstDay?: number;
}

/** The first day of the week where the language is spoken (Monday for
    Ukrainian, Sunday for US English), as 0–6 with 0 = Sunday. Monday when the
    browser cannot tell. */
export const firstDayOfWeek = (language: string): number => {
  try {
    const locale = new Intl.Locale(language) as Intl.Locale & {
      getWeekInfo?: () => WeekInfo;
      weekInfo?: WeekInfo;
    };
    const info = locale.getWeekInfo?.() ?? locale.weekInfo;
    if (info?.firstDay !== undefined) return info.firstDay % 7; // Intl uses 7 for Sunday
  } catch {
    /* unknown tag */
  }
  return 1;
};
