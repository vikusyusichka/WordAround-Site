import { useCallback } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';

import { DiscoverPage } from '@/components/share/DiscoverPage';
import { PublicFrame } from '@/components/shell/PublicFrame';
import { DISCOVER_QUERY_MAX, isDiscoverKind, type DiscoverKind } from '@/lib/discoverService';
import { waitForAuthReady } from '@/stores/sessionStore';

interface DiscoverSearch {
  q?: string;
  tab?: DiscoverKind;
}

/* /discover — public sets, folders and tests. Outside the signed-in area, so a
   visitor can look around before making an account. */
export const Route = createFileRoute('/discover')({
  validateSearch: (search: Record<string, unknown>): DiscoverSearch => ({
    q:
      typeof search.q === 'string' && search.q.trim()
        ? search.q.slice(0, DISCOVER_QUERY_MAX)
        : undefined,
    /* Sets are the default, so they need no parameter. */
    tab: isDiscoverKind(search.tab) && search.tab !== 'sets' ? search.tab : undefined,
  }),
  beforeLoad: () => waitForAuthReady(),
  component: DiscoverRoute,
});

function DiscoverRoute() {
  const navigate = useNavigate();
  const { q, tab } = Route.useSearch();
  const onChange = useCallback(
    ({ query, kind }: { query: string; kind: DiscoverKind }) =>
      void navigate({
        to: '/discover',
        search: {
          q: query.trim() ? query : undefined,
          tab: kind === 'sets' ? undefined : kind,
        },
        replace: true,
      }),
    [navigate],
  );
  return (
    <PublicFrame>
      <DiscoverPage query={q ?? ''} kind={tab ?? 'sets'} onChange={onChange} />
    </PublicFrame>
  );
}
