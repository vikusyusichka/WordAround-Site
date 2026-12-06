/* How many never-reviewed cards the learner has met today, so the daily
   new-card cap holds across several sessions in one day. Per device, in
   localStorage, one counter per signed-in account; a lost counter only
   means a few extra new cards, never a lost schedule. */
import { accountKey } from '@/lib/accountScope';

const KEY = 'grammarNotes.reviewNewToday';

const today = (now: number) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

export const newReviewedToday = (now: number = Date.now()): number => {
  try {
    const raw = localStorage.getItem(accountKey(KEY));
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { day?: string; count?: number };
    return parsed.day === today(now) && typeof parsed.count === 'number' ? parsed.count : 0;
  } catch {
    return 0;
  }
};

export const recordNewReviewed = (now: number = Date.now()): void => {
  try {
    localStorage.setItem(accountKey(KEY), JSON.stringify({ day: today(now), count: newReviewedToday(now) + 1 }));
  } catch {
    /* best-effort */
  }
};
