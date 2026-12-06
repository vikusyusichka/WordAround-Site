/* Words for the activity numbers: durations, days, an exercise's name and
   result. Shared by the learner's own stats and the teacher's view. */
import type { TFunction } from 'i18next';

import type { ActivityEvent } from '@/lib/activity/model';
import { dayStart } from '@/lib/activity/model';

/** "45 s", "12 min", "1 h 5 min". */
export const formatDuration = (seconds: number, t: TFunction): string => {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return t('stats.time.s', { n: total });
  const minutes = Math.round(total / 60);
  if (minutes < 60) return t('stats.time.m', { n: minutes });
  return t('stats.time.hm', { h: Math.floor(minutes / 60), m: minutes % 60 });
};

/** "Wednesday, 3 December". */
export const formatDayLong = (day: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(dayStart(day));

/** "Wed, 3 Dec". */
export const formatDayShort = (day: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(dayStart(day));

/** "Wed" — a column label in a week. */
export const formatWeekday = (day: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(dayStart(day));

/** "14:05", "9:05", "7:05 PM". */
export const formatClock = (at: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(at);

/** What it was: "Flashcards", "Speaking · Debate". */
export const exerciseKindLabel = (event: ActivityEvent, t: TFunction): string => {
  const kind = t(`activity.kinds.${event.kind}`);
  const mode = event.mode ? t(`activity.modes.${event.mode}`, { defaultValue: '' }) : '';
  return mode ? `${kind} · ${mode}` : kind;
};

/** How it went: "8/10 · 80%", "Band 6.5", "62 points · passed", "250 words".
    Empty when the exercise has no mark. */
export const exerciseResult = (event: ActivityEvent, t: TFunction): string => {
  const parts: string[] = [];
  if (event.correct !== undefined && event.total) parts.push(`${event.correct}/${event.total}`);
  if (event.percent !== undefined) parts.push(`${Math.round(event.percent)}%`);
  if (event.band !== undefined) parts.push(t('stats.result.band', { band: event.band }));
  /* `count`, so each language picks its own form — QA saw "1 words". */
  if (event.points !== undefined) parts.push(t('stats.result.points', { count: event.points }));
  if (event.passed !== undefined) parts.push(t(event.passed ? 'stats.result.passed' : 'stats.result.notPassed'));
  if (event.words) parts.push(t('stats.result.words', { count: event.words }));
  if (parts.length === 0 && event.items) parts.push(t('stats.result.items', { n: event.items }));
  return parts.join(' · ');
};
