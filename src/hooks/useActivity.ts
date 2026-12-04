/* Reading a learner's activity for a period. Takes the learner's uid rather
   than "me", so the teacher's view of a student uses the same hooks. */
import { useQueries, useQuery } from '@tanstack/react-query';

import {
  ACTIVITY_QUERY_ROOT,
  fetchActivityDays,
  fetchActivityEvents,
} from '@/lib/activity/activityStore';
import { summarizeActivity, type ActivitySummary, type RangeBounds } from '@/lib/activity/summary';

export const activityDaysKey = (uid: string | null, fromDay: string, toDay: string) =>
  [ACTIVITY_QUERY_ROOT, 'days', uid, fromDay, toDay] as const;

export const activityEventsKey = (uid: string | null, fromMs: number, toMs: number) =>
  [ACTIVITY_QUERY_ROOT, 'events', uid, fromMs, toMs] as const;

export const useActivityPeriod = (uid: string | null, bounds: RangeBounds) => {
  const days = useQuery({
    queryKey: activityDaysKey(uid, bounds.fromDay, bounds.toDay),
    queryFn: () => fetchActivityDays(uid as string, bounds.fromDay, bounds.toDay),
    enabled: !!uid,
  });
  const events = useQuery({
    queryKey: activityEventsKey(uid, bounds.fromMs, bounds.toMs),
    queryFn: () => fetchActivityEvents(uid as string, bounds.fromMs, bounds.toMs),
    enabled: !!uid,
  });
  return {
    days: days.data,
    events: events.data,
    isLoading: days.isLoading || events.isLoading,
    isError: days.isError || events.isError,
    isFetching: days.isFetching || events.isFetching,
    refetch: () => {
      void days.refetch();
      void events.refetch();
    },
  };
};

/** The same period for every student in a class, for the teacher's table.
    Per student: the summary, undefined while loading, null when it can't be
    read (their consent is gone). The keys are useActivityPeriod's, so opening
    one student shows straight away what the table already read. */
export const useStudentsActivity = (
  uids: string[],
  bounds: RangeBounds,
): Map<string, ActivitySummary | null | undefined> => {
  const days = useQueries({
    queries: uids.map((uid) => ({
      queryKey: activityDaysKey(uid, bounds.fromDay, bounds.toDay),
      queryFn: () => fetchActivityDays(uid, bounds.fromDay, bounds.toDay),
    })),
  });
  const events = useQueries({
    queries: uids.map((uid) => ({
      queryKey: activityEventsKey(uid, bounds.fromMs, bounds.toMs),
      queryFn: () => fetchActivityEvents(uid, bounds.fromMs, bounds.toMs),
    })),
  });
  return new Map(
    uids.map((uid, i) => {
      const d = days[i];
      const e = events[i];
      if (d?.isError || e?.isError) return [uid, null];
      if (!d?.data || !e?.data) return [uid, undefined];
      return [uid, summarizeActivity(bounds.days, d.data, e.data)];
    }),
  );
};
