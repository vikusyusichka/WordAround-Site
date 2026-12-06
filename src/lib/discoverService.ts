/* Discover — finding what other people share publicly.

   Only `public` items can be listed (the rules insist, and every query here
   says so). Firestore has no full-text search, so each public item carries
   the beginnings of the words of its title (`searchTokens`, see sharing.ts):
   the query asks for the longest word typed, and the other words are checked
   here on what comes back.

   No query sorts on the server: that would need an index the owner has to
   create by hand in the Firebase console. A page of matches is fetched and
   sorted here instead, newest first. */
import {
  collection,
  getDocs,
  limit,
  query,
  where,
  type QueryConstraint,
} from 'firebase/firestore';

import { testFromFirestore } from '@/lib/customTests/customTestStorage';
import type { CustomTest } from '@/lib/customTests/model';
import { db } from '@/lib/firebase';
import { sharedFolderFromFirestore, type SharedFolder } from '@/lib/sharedFolderService';
import { sharedSetFromFirestore, type SharedSet } from '@/lib/sharedSetService';
import { matchesSearch, searchTokenForQuery } from '@/lib/sharing';

/** How many public items one search reads at most. */
export const DISCOVER_LIMIT = 60;

/** The longest search the page takes. The field stops at the same length, so
    what is typed and what is searched never differ. */
export const DISCOVER_QUERY_MAX = 100;

export type DiscoverKind = 'sets' | 'folders' | 'tests';
export const DISCOVER_KINDS: DiscoverKind[] = ['sets', 'folders', 'tests'];

export const isDiscoverKind = (value: unknown): value is DiscoverKind =>
  DISCOVER_KINDS.includes(value as DiscoverKind);

const COLLECTION: Record<DiscoverKind, string> = {
  sets: 'sharedSets',
  folders: 'sharedFolders',
  tests: 'customTests',
};

/** The query for public items of a kind: those whose title matches `text`
    (all of them when it is empty), or those of one author. Pure, for testing. */
export const discoverConstraints = (
  text: string,
  ownerId?: string,
): QueryConstraint[] => {
  const constraints: QueryConstraint[] = [where('visibility', '==', 'public')];
  if (ownerId) constraints.push(where('ownerId', '==', ownerId));
  const token = searchTokenForQuery(text);
  if (token) constraints.push(where('searchTokens', 'array-contains', token));
  constraints.push(limit(DISCOVER_LIMIT));
  return constraints;
};

/** Keeps what matches every word typed, newest first. Pure, for testing. */
export const refineResults = <T extends { title: string; updatedAt: number }>(
  items: T[],
  text: string,
): T[] =>
  items
    .filter((item) => matchesSearch(item.title, text))
    .sort((a, b) => b.updatedAt - a.updatedAt);

const run = async (kind: DiscoverKind, text: string, ownerId?: string) => {
  const snapshot = await getDocs(
    query(collection(db, COLLECTION[kind]), ...discoverConstraints(text, ownerId)),
  );
  return snapshot.docs;
};

export const searchPublicSets = async (text: string, ownerId?: string): Promise<SharedSet[]> =>
  refineResults(
    (await run('sets', text, ownerId))
      .map((d) => sharedSetFromFirestore(d.data(), d.id))
      .filter((s): s is SharedSet => s !== null),
    text,
  );

export const searchPublicFolders = async (
  text: string,
  ownerId?: string,
): Promise<SharedFolder[]> =>
  refineResults(
    (await run('folders', text, ownerId))
      .map((d) => sharedFolderFromFirestore(d.data(), d.id))
      .filter((f): f is SharedFolder => f !== null),
    text,
  );

export const searchPublicTests = async (text: string, ownerId?: string): Promise<CustomTest[]> =>
  refineResults(
    (await run('tests', text, ownerId)).map((d) => testFromFirestore(d.data(), d.id)),
    text,
  );
