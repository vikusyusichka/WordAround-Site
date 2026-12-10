/* Saving and reading the activity log in Firestore.

   Saving never gets in the way of practice: every write is fire-and-forget
   and a failure is only logged. Firestore keeps writes made offline and sends
   them later, so a session finished without a connection still counts.

   Reading takes the learner's uid, not "me": a teacher reads a student's log
   with the same calls (the rules allow it while the student's consent record
   exists). No query here needs a composite index. */
import {
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';

import { auth, db } from '@/lib/firebase';
import { activityDayDoc, activityDaysCollection, activityEventsCollection } from '@/lib/firestore';
import { queryClient } from '@/lib/queryClient';

import type { DrainedTime } from './activityClock';
import {
  activityDayFrom,
  activityEventFrom,
  buildActivityEvent,
  type ActivityDay,
  type ActivityEvent,
  type NewActivityEvent,
  withoutReplaced,
} from './model';

/** Query keys start with this, so one invalidation refreshes every view. */
export const ACTIVITY_QUERY_ROOT = 'activity';

/** Most events one read returns: plenty for a month of normal practice. */
export const MAX_EVENTS = 500;

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/* Until the rules for these collections are published every write is
   refused. Say so once, not every two minutes. */
const warned = new Set<string>();
const warnOnce = (what: string, error: unknown) => {
  const code = (error as { code?: string } | null)?.code ?? 'unknown';
  if (warned.has(`${what}:${code}`)) return;
  warned.add(`${what}:${code}`);
  console.warn(`[activity] could not save ${what} (${code})`, error);
};

const refreshViews = () =>
  void queryClient.invalidateQueries({ queryKey: [ACTIVITY_QUERY_ROOT] });

/** Key of one learner's exercises on these sets and tests (what homework
    progress is counted from). */
export const refEventsKey = (uid: string | null, refIds: string[]) =>
  [ACTIVITY_QUERY_ROOT, 'refs', uid, [...refIds].sort().join(',')] as const;

/* Invalidating only marks a list stale: the class page, not on screen while
   the test ran, showed its old "0/3" for a moment on the way back before the
   new read landed (QA). The new exercise goes into every cached list it
   belongs to straight away; the refetch then confirms it. */
const addToCachedRefLists = (uid: string, event: ActivityEvent) => {
  const refId = event.refId;
  if (!refId) return;
  queryClient.setQueriesData<ActivityEvent[]>(
    {
      queryKey: [ACTIVITY_QUERY_ROOT, 'refs', uid],
      predicate: (q) => String(q.queryKey[3] ?? '').split(',').includes(refId),
    },
    (old) => (old ? withoutReplaced([...old.filter((e) => e.id !== event.id), event]) : old),
  );
};

/** Add time spent to the day totals. Resolves false if it was not saved.
    Time of an account no longer signed in is dropped (resolves true): the
    save that ran after signing out was refused by the rules and showed up
    as "permission-denied" in the console (QA). */
export const saveActivityTime = async (uid: string, time: DrainedTime): Promise<boolean> => {
  const days = Object.entries(time);
  if (days.length === 0) return true;
  if (auth.currentUser?.uid !== uid) return true;
  const batch = writeBatch(db);
  for (const [day, areas] of days) {
    const total = Object.values(areas).reduce((sum, s) => sum + (s ?? 0), 0);
    if (total <= 0) continue;
    const areaIncrements = Object.fromEntries(
      Object.entries(areas).map(([area, s]) => [area, increment(s ?? 0)]),
    );
    batch.set(
      activityDayDoc(uid, day),
      { day, activeSec: increment(total), areas: areaIncrements, updatedAt: Date.now() },
      { merge: true },
    );
  }
  try {
    await batch.commit();
    refreshViews();
    return true;
  } catch (error) {
    warnOnce('time', error);
    return false;
  }
};

/* Signing out first saves the time not yet saved (useActivityTracker
   registers how), while the account can still write it. */
let flushTime: (() => Promise<void>) | null = null;

export const registerActivityFlush = (flush: () => Promise<void>): (() => void) => {
  flushTime = flush;
  return () => {
    if (flushTime === flush) flushTime = null;
  };
};

/** Save the time so far now; resolves once it is written (or given up). */
export const flushActivityTime = (): Promise<void> => flushTime?.() ?? Promise.resolve();

/** What logActivity wrote: enough for a later record to replace it. */
export interface LoggedActivity {
  id: string;
  startedAt: number;
  durationSec: number;
  words?: number;
}

/** Record one finished exercise for whoever is signed in. Fire-and-forget:
    call it where the exercise ends and carry on.

    With `replacing`, the record takes the place of that earlier one (an
    essay checked again): same start, so it lists where the first one did,
    and the day's totals count it once. Returns null when nobody is signed
    in. */
export const logActivity = (
  input: NewActivityEvent,
  replacing?: LoggedActivity | null,
): LoggedActivity | null => {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const event = buildActivityEvent(
    replacing
      ? {
          ...input,
          replaces: replacing.id,
          startedAt: replacing.startedAt,
          durationSec: input.durationSec ?? replacing.durationSec,
        }
      : input,
    newId(),
  );
  const { id, ...data } = event;
  const wordsAdded = (event.words ?? 0) - (replacing?.words ?? 0);
  const batch = writeBatch(db);
  batch.set(doc(activityEventsCollection(uid), id), data);
  batch.set(
    activityDayDoc(uid, event.day),
    {
      day: event.day,
      ...(replacing ? {} : { exercises: increment(1) }),
      ...(wordsAdded !== 0 ? { words: increment(wordsAdded) } : {}),
      updatedAt: Date.now(),
    },
    { merge: true },
  );
  /* The page showing it can refresh at once: a read now already includes
     this write, even before the server has it. */
  const committing = batch.commit();
  addToCachedRefLists(uid, event);
  refreshViews();
  committing.catch((error: unknown) => warnOnce('an exercise', error));
  /* The time in the app is saved with it (useActivityTracker), so a teacher
     looking right after a test does not see it next to 0 s (QA). */
  window.dispatchEvent(new Event(EXERCISE_LOGGED_EVENT));
  return { id, startedAt: event.startedAt, durationSec: event.durationSec, words: event.words };
};

/** Fired once an exercise is logged; the time tracker saves on it. */
export const EXERCISE_LOGGED_EVENT = 'wa:exercise-logged';

/** Day totals from `fromDay` to `toDay` (YYYY-MM-DD, both included). */
export const fetchActivityDays = async (
  uid: string,
  fromDay: string,
  toDay: string,
): Promise<ActivityDay[]> => {
  const snap = await getDocs(
    query(activityDaysCollection(uid), where('day', '>=', fromDay), where('day', '<=', toDay)),
  );
  return snap.docs
    .map((d) => activityDayFrom(d.id, d.data()))
    .sort((a, b) => a.day.localeCompare(b.day));
};

/* Firestore takes at most 30 values in one `in` filter. */
const REFS_PER_QUERY = 30;

/**
 * Every exercise done on any of these sets or tests, in no particular order
 * — what a teacher's assignments are counted from. Filtering on refId alone
 * (no time range, no sorting) is what keeps it free of composite indexes;
 * the caller drops what is too old.
 */
export const fetchActivityEventsForRefs = async (
  uid: string,
  refIds: string[],
): Promise<ActivityEvent[]> => {
  const unique = [...new Set(refIds)].filter(Boolean);
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += REFS_PER_QUERY) chunks.push(unique.slice(i, i + REFS_PER_QUERY));
  const snaps = await Promise.all(
    chunks.map((ids) => getDocs(query(activityEventsCollection(uid), where('refId', 'in', ids)))),
  );
  return withoutReplaced(
    snaps.flatMap((snap) =>
      snap.docs.flatMap((d) => {
        const event = activityEventFrom(d.id, d.data());
        return event ? [event] : [];
      }),
    ),
  );
};

/** Exercises started from `fromMs` up to (not including) `toMs`, newest first. */
export const fetchActivityEvents = async (
  uid: string,
  fromMs: number,
  toMs: number,
): Promise<ActivityEvent[]> => {
  const snap = await getDocs(
    query(
      activityEventsCollection(uid),
      where('startedAt', '>=', fromMs),
      where('startedAt', '<', toMs),
      orderBy('startedAt', 'desc'),
      limit(MAX_EVENTS),
    ),
  );
  return withoutReplaced(
    snap.docs.flatMap((d) => {
      const event = activityEventFrom(d.id, d.data());
      return event ? [event] : [];
    }),
  );
};
