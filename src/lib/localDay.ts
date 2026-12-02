/* Local calendar-day arithmetic in epoch millis.

   A local day is not always 24 hours: on a daylight-saving change it is 23 or
   25. Code that steps or divides by a fixed 86 400 000 ms lands an hour off on
   those days — a reminder fires at 08:00 instead of 09:00, a card due just
   after midnight is counted on the wrong day. Everything here goes through
   Date's own calendar fields instead. */

/** Local midnight at the start of the day containing `at`. */
export const startOfLocalDay = (at: Date | number = new Date()): number => {
  const d = new Date(at);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Local midnight `days` calendar days after the day containing `at`
    (negative goes back). */
export const addLocalDays = (at: Date | number, days: number): number => {
  const d = new Date(startOfLocalDay(at));
  d.setDate(d.getDate() + days);
  return d.getTime();
};

/** The same wall-clock time `days` calendar days later — not `days × 24 h`. */
export const shiftByLocalDays = (at: Date | number, days: number): number => {
  const d = new Date(at);
  d.setDate(d.getDate() + days);
  return d.getTime();
};

/** Whole calendar days from the day containing `from` to the day containing
    `to` (negative when `to` is earlier). */
export const localDaysBetween = (from: Date | number, to: Date | number): number => {
  const a = new Date(startOfLocalDay(from));
  const b = new Date(startOfLocalDay(to));
  /* Both are local midnights, so the UTC difference of their calendar fields
     is an exact multiple of a day. */
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
};
