/* Keeps the site's open tabs in step. Whenever a tab invalidates cached data
   after a change (a new set, a renamed folder, a deleted note), every other
   tab of the site invalidates the same data and reads it again.

   QA: a set made in one tab didn't show in the other until a reload — the
   second tab had no way of knowing. Mirroring invalidations, rather than
   listing what to refresh, covers every kind of data the same way and stays
   right as mutations are added. A key passed with a `predicate` (a function,
   which can't be sent) is not mirrored. */
import type { InvalidateQueryFilters, QueryClient, QueryKey } from '@tanstack/react-query';

const CHANNEL = 'wordaround-data';

interface Message {
  queryKey?: QueryKey;
  exact?: boolean;
}

export const startCrossTabSync = (
  qc: QueryClient,
  open: (name: string) => BroadcastChannel | null = (name) =>
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(name),
): (() => void) => {
  const channel = open(CHANNEL);
  if (!channel) return () => {};

  const invalidateHere = qc.invalidateQueries.bind(qc);

  const send = (filters: InvalidateQueryFilters | undefined) => {
    if (filters?.predicate) return;
    const message: Message = { queryKey: filters?.queryKey, exact: filters?.exact };
    try {
      channel.postMessage(message);
    } catch {
      /* a key that can't be copied: this tab is still right */
    }
  };

  qc.invalidateQueries = ((filters, options) => {
    send(filters as InvalidateQueryFilters | undefined);
    return invalidateHere(filters, options);
  }) as QueryClient['invalidateQueries'];

  /* Applied with the original method, so it isn't sent back out. */
  channel.onmessage = (event: MessageEvent<Message>) => {
    const { queryKey, exact } = event.data ?? {};
    if (queryKey !== undefined && !Array.isArray(queryKey)) return;
    void invalidateHere(queryKey ? { queryKey, exact } : undefined);
  };

  return () => {
    qc.invalidateQueries = invalidateHere;
    channel.close();
  };
};
