/* Reading a learner's activity for a period. Takes the learner's uid rather
   than "me", so the teacher's view of a student uses the same hooks. */
import { useQuery } from '@tanstack/react-query';

import {
  ACTIVITY_QUERY_ROOT,
  fetchActivityDays,
  fetchActivityEvents,
} from '@/lib/activity/activityStore';
import type { RangeBounds } from '@/lib/activity/summary';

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
