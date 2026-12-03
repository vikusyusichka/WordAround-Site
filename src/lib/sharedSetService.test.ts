import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase', () => ({ db: { __db: true } }));

const fs = vi.hoisted(() => {
  class Timestamp {
    millis: number;
    constructor(m: number) {
      this.millis = m;
    }
    static fromMillis(m: number) {
      return new Timestamp(m);
    }
    toMillis() {
      return this.millis;
    }
  }
  return {
    Timestamp,
    setDoc: vi.fn().mockResolvedValue(undefined),
    getDoc: vi.fn(),
    getDocs: vi.fn(),
    deleteDoc: vi.fn().mockResolvedValue(undefined),
    collection: vi.fn((_db: unknown, ...segs: string[]) => ({ path: segs.join('/') })),
    doc: vi.fn((col: { path: string }, id: string) => ({ path: `${col.path}/${id}` })),
    query: vi.fn((col: unknown, ...rest: unknown[]) => ({ col, rest })),
    where: vi.fn((field: string, op: string, value: unknown) => ({ field, op, value })),
  };
});

vi.mock('firebase/firestore', () => fs);

import type { FlashcardSet } from './models';
import {
  applySetVisibility,
  copyOfSharedSet,
  isSharedCopyStale,
  refreshSharedSet,
  setFromShared,
  sharedSetData,
  sharedSetFromFirestore,
  unpublishIfShared,
  type SharedSet,
} from './sharedSetService';

const set: FlashcardSet = {
  id: 'set1',
  ownerUID: 'u1',
  ownerEmail: 'owner@example.com',
  title: 'Café words',
  description: 'At the café',
  privacy: 'Private',
  folderID: 'f1',
  folderName: 'Spanish',
  colorHex: '#4A90E2',
  icon: { type: 'systemName', value: 'cup.and.saucer' },
  cards: [
    { id: 'a', word: 'coffee', translation: 'кава', example: '' },
    { id: 'b', word: 'tea', translation: 'чай', example: 'Tea, please.' },
  ],
  createdAt: 1_000,
  updatedAt: 5_000,
};

const shared = (over: Partial<SharedSet> = {}): SharedSet => ({
  id: 'set1',
  ownerId: 'u1',
  ownerName: 'Vika',
  title: set.title,
  description: set.description,
  colorHex: set.colorHex,
  icon: set.icon,
  cards: set.cards,
  cardCount: 2,
  visibility: 'link',
  sourceUpdatedAt: 5_000,
  sharedAt: 2_000,
  updatedAt: 5_000,
  ...over,
});

const snapshotOf = (data: Record<string, unknown> | null) => ({
  id: 'set1',
  exists: () => data !== null,
  data: () => data,
});

describe('sharedSetService', () => {
  beforeEach(() => {
    fs.setDoc.mockClear();
    fs.deleteDoc.mockClear();
    fs.getDoc.mockReset();
  });

  it('the shared copy carries the cards and search words, never the email or folder', () => {
    const data = sharedSetData(set, 'public', 'Vika', 9_000, 2_000);
    expect(data).toMatchObject({
      id: 'set1',
      ownerId: 'u1',
      ownerName: 'Vika',
      title: 'Café words',
      cardCount: 2,
      visibility: 'public',
    });
    expect(data).not.toHaveProperty('ownerEmail');
    expect(data).not.toHaveProperty('folderID');
    expect(data).not.toHaveProperty('folderName');
    expect(data.searchTokens).toEqual(expect.arrayContaining(['ca', 'cafe', 'wo', 'words']));
    expect((data.sharedAt as { millis: number }).millis).toBe(2_000);
    expect((data.sourceUpdatedAt as { millis: number }).millis).toBe(5_000);
  });

  it('reads a copy back, and ignores one with no valid visibility', () => {
    const data = sharedSetData(set, 'link', 'Vika', 9_000, 2_000);
    const back = sharedSetFromFirestore(data, 'set1');
    expect(back).toMatchObject({ id: 'set1', ownerId: 'u1', visibility: 'link', cardCount: 2 });
    expect(back?.cards.map((c) => c.word)).toEqual(['coffee', 'tea']);
    expect(sharedSetFromFirestore({ ...data, visibility: 'private' }, 'set1')).toBeNull();
    expect(sharedSetFromFirestore({ ...data, visibility: undefined }, 'set1')).toBeNull();
  });

  it('a shared set opens as a read-only set marked with its author', () => {
    const opened = setFromShared(shared());
    expect(opened.sharedFrom).toEqual({ ownerId: 'u1', ownerName: 'Vika' });
    expect(opened.ownerEmail).toBe('');
    expect(opened.folderID).toBeNull();
  });

  it('a saved copy is a new private set of the reader, with its own card objects', () => {
    const source = shared();
    const copy = copyOfSharedSet(source, 'u2', 'reader@example.com', 'new1', 7_000);
    expect(copy).toMatchObject({
      id: 'new1',
      ownerUID: 'u2',
      privacy: 'Private',
      folderID: null,
      createdAt: 7_000,
    });
    expect(copy.sharedFrom).toBeUndefined();
    expect(copy.cards).toEqual(source.cards);
    expect(copy.cards[0]).not.toBe(source.cards[0]);
  });

  it('private deletes an existing copy, and does nothing when there is none', async () => {
    await applySetVisibility(set, 'private', 'Vika', shared());
    expect(fs.deleteDoc).toHaveBeenCalledWith({ path: 'sharedSets/set1' });
    fs.deleteDoc.mockClear();
    await applySetVisibility(set, 'private', 'Vika', null);
    expect(fs.deleteDoc).not.toHaveBeenCalled();
    expect(fs.setDoc).not.toHaveBeenCalled();
  });

  it('sharing keeps the date it was first shared', async () => {
    await applySetVisibility(set, 'public', 'Vika', shared({ sharedAt: 2_000 }));
    const [ref, data] = fs.setDoc.mock.calls[0] as [{ path: string }, Record<string, unknown>];
    expect(ref.path).toBe('sharedSets/set1');
    expect(data.visibility).toBe('public');
    expect((data.sharedAt as { millis: number }).millis).toBe(2_000);
  });

  it('refreshing rewrites only a copy that exists and is the owner’s', async () => {
    fs.getDoc.mockResolvedValueOnce(snapshotOf(null));
    await refreshSharedSet(set, 'Vika');
    expect(fs.setDoc).not.toHaveBeenCalled();

    fs.getDoc.mockResolvedValueOnce(
      snapshotOf(sharedSetData({ ...set, ownerUID: 'someone' }, 'link', 'X', 1, 1)),
    );
    await refreshSharedSet(set, 'Vika');
    expect(fs.setDoc).not.toHaveBeenCalled();

    fs.getDoc.mockResolvedValueOnce(snapshotOf(sharedSetData(set, 'public', 'Vika', 1, 1)));
    await refreshSharedSet({ ...set, title: 'New title' }, 'Vika');
    const [, data] = fs.setDoc.mock.calls[0] as [unknown, Record<string, unknown>];
    expect(data).toMatchObject({ title: 'New title', visibility: 'public' });
  });

  it('deleting a set removes its copy only when there is one of the owner’s', async () => {
    fs.getDoc.mockResolvedValueOnce(snapshotOf(null));
    await unpublishIfShared('set1', 'u1');
    expect(fs.deleteDoc).not.toHaveBeenCalled();

    fs.getDoc.mockResolvedValueOnce(snapshotOf(sharedSetData(set, 'link', 'Vika', 1, 1)));
    await unpublishIfShared('set1', 'u1');
    expect(fs.deleteDoc).toHaveBeenCalledWith({ path: 'sharedSets/set1' });
  });

  it('a copy is stale once the set is more than a second newer', () => {
    expect(isSharedCopyStale({ ...set, updatedAt: 5_900 }, shared())).toBe(false);
    expect(isSharedCopyStale({ ...set, updatedAt: 6_500 }, shared())).toBe(true);
  });
});
