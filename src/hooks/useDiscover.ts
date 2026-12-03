/* Discover and author pages: public sets, folders and tests (see
   lib/discoverService.ts). Work signed out. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import type { CustomTest } from '@/lib/customTests/model';
import {
  searchPublicFolders,
  searchPublicSets,
  searchPublicTests,
  type DiscoverKind,
} from '@/lib/discoverService';
import type { SharedFolder } from '@/lib/sharedFolderService';
import type { SharedSet } from '@/lib/sharedSetService';
import { normalizeSearchText } from '@/lib/sharing';

export type DiscoverResults =
  | { kind: 'sets'; items: SharedSet[] }
  | { kind: 'folders'; items: SharedFolder[] }
  | { kind: 'tests'; items: CustomTest[] };

const fetchResults = async (
  kind: DiscoverKind,
  text: string,
  ownerId?: string,
): Promise<DiscoverResults> => {
  if (kind === 'sets') return { kind, items: await searchPublicSets(text, ownerId) };
  if (kind === 'folders') return { kind, items: await searchPublicFolders(text, ownerId) };
  return { kind, items: await searchPublicTests(text, ownerId) };
};

/** Public items of one kind matching `text` — all of an author's when
    `ownerId` is given. Keeps showing the last results while the next load. */
export const useDiscover = (kind: DiscoverKind, text: string, ownerId?: string) => {
  const normalized = normalizeSearchText(text).trim();
  return useQuery({
    queryKey: ['discover', kind, ownerId ?? null, normalized],
    queryFn: () => fetchResults(kind, normalized, ownerId),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
};
