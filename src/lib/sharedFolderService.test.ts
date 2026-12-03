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

import type { FlashcardSet, Folder } from './models';
import {
  applyFolderVisibility,
  isSharedFolderStale,
  newSetsToShare,
  refreshSharedFolder,
  setsToShareWithFolder,
  sharedFolderData,
  sharedFolderFromFirestore,
  unpublishFolderIfShared,
  type SharedFolder,
} from './sharedFolderService';

const folder: Folder = {
  id: 'f1',
  ownerUID: 'u1',
  title: 'Spanish basics',
  description: 'Start here',
  colorHex: '#3CCF91',
  createdAt: 1_000,
  updatedAt: 2_000,
};

const makeSet = (id: string): FlashcardSet => ({
  id,
  ownerUID: 'u1',
  ownerEmail: 'owner@example.com',
  title: `Set ${id}`,
  description: '',
  privacy: 'Private',
  folderID: 'f1',
  folderName: 'Spanish basics',
  colorHex: '#FF5759',
  icon: { type: 'systemName', value: 'star' },
  cards: [],
  createdAt: 1_000,
  updatedAt: 2_000,
});

const a = makeSet('a');
const b = makeSet('b');
const c = makeSet('c');

const shared = (over: Partial<SharedFolder> = {}): SharedFolder => ({
  id: 'f1',
  ownerId: 'u1',
  ownerName: 'Vika',
  title: folder.title,
  description: folder.description,
  colorHex: folder.colorHex,
  setIds: ['a', 'b'],
  visibility: 'link',
  sharedAt: 1_500,
  updatedAt: 1_500,
  ...over,
});

/** What fetchMySharedSets reads: the ids of my shared sets. */
const mySharedSets = (...ids: string[]) =>
  fs.getDocs.mockResolvedValueOnce({
    docs: ids.map((id) => ({
      id,
      data: () => ({ ownerId: 'u1', visibility: 'link', title: id, cards: [] }),
    })),
  });

const writtenPaths = () =>
  fs.setDoc.mock.calls.map(([ref]) => (ref as { path: string }).path);

describe('sharedFolderService', () => {
  beforeEach(() => {
    fs.setDoc.mockClear();
    fs.deleteDoc.mockClear();
    fs.getDoc.mockReset();
    fs.getDocs.mockReset();
  });

  it('the copy lists the sets in order and leaves the owner’s email out', () => {
    const data = sharedFolderData(folder, ['a', 'b'], 'public', 'Vika', 9_000, 1_500);
    expect(data).toMatchObject({
      id: 'f1',
      ownerId: 'u1',
      title: 'Spanish basics',
      setIds: ['a', 'b'],
      visibility: 'public',
    });
    expect(data).not.toHaveProperty('ownerEmail');
    expect(data.searchTokens).toEqual(expect.arrayContaining(['sp', 'spanish', 'basics']));
  });

  it('reads a copy back, dropping bad set ids and refusing a bad visibility', () => {
    const data = { ...sharedFolderData(folder, ['a'], 'link', 'Vika', 1, 1), setIds: ['a', '', 3] };
    expect(sharedFolderFromFirestore(data, 'f1')?.setIds).toEqual(['a']);
    expect(sharedFolderFromFirestore({ ...data, visibility: 'private' }, 'f1')).toBeNull();
  });

  it('sharing a folder shares its private sets by link first, then the folder', async () => {
    mySharedSets('b');
    await applyFolderVisibility(folder, [a, b, c], 'public', 'Vika', null, 9_000);
    expect(writtenPaths()).toEqual(['sharedSets/a', 'sharedSets/c', 'sharedFolders/f1']);
    const setData = fs.setDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(setData.visibility).toBe('link');
    const folderData = fs.setDoc.mock.calls[2][1] as Record<string, unknown>;
    expect(folderData).toMatchObject({ visibility: 'public', setIds: ['a', 'b', 'c'] });
  });

  it('making a folder private deletes only its copy', async () => {
    await applyFolderVisibility(folder, [a, b], 'private', 'Vika', shared());
    expect(fs.deleteDoc).toHaveBeenCalledWith({ path: 'sharedFolders/f1' });
    expect(fs.setDoc).not.toHaveBeenCalled();
    expect(fs.getDocs).not.toHaveBeenCalled();
  });

  it('picks the sets to share', () => {
    expect(setsToShareWithFolder([a, b, c], new Set(['b']))).toEqual([a, c]);
    /* b was in the copy and is private now: made private on purpose. */
    expect(newSetsToShare([a, b, c], shared({ setIds: ['a', 'b'] }), new Set(['a']))).toEqual([c]);
  });

  it('spots a copy that no longer matches the folder', () => {
    expect(isSharedFolderStale(folder, [a, b], shared())).toBe(false);
    expect(isSharedFolderStale({ ...folder, title: 'New' }, [a, b], shared())).toBe(true);
    expect(isSharedFolderStale(folder, [b, a], shared())).toBe(true);
    expect(isSharedFolderStale(folder, [a, b, c], shared())).toBe(true);
    expect(isSharedFolderStale(folder, [a], shared())).toBe(true);
  });

  it('refreshing shares new sets and keeps the visibility and first-shared date', async () => {
    await refreshSharedFolder(folder, [a, b, c], shared({ visibility: 'public' }), new Set(['a']), 'Vika', 9_000);
    expect(writtenPaths()).toEqual(['sharedSets/c', 'sharedFolders/f1']);
    const folderData = fs.setDoc.mock.calls[1][1] as Record<string, unknown>;
    expect(folderData).toMatchObject({ visibility: 'public', setIds: ['a', 'b', 'c'] });
    expect((folderData.sharedAt as { millis: number }).millis).toBe(1_500);
  });

  it('deleting a folder removes its copy only when the owner has one', async () => {
    fs.getDoc.mockResolvedValueOnce({ id: 'f1', exists: () => false, data: () => null });
    await unpublishFolderIfShared('f1', 'u1');
    expect(fs.deleteDoc).not.toHaveBeenCalled();

    fs.getDoc.mockResolvedValueOnce({
      id: 'f1',
      exists: () => true,
      data: () => sharedFolderData(folder, [], 'link', 'Vika', 1, 1),
    });
    await unpublishFolderIfShared('f1', 'u1');
    expect(fs.deleteDoc).toHaveBeenCalledWith({ path: 'sharedFolders/f1' });
  });
});
