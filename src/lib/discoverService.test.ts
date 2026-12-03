import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase', () => ({ db: { __db: true }, storage: {} }));

vi.mock('firebase/firestore', () => ({
  Timestamp: class {
    static fromMillis() {
      return {};
    }
  },
  collection: vi.fn(),
  getDocs: vi.fn(),
  query: vi.fn(),
  where: (field: string, op: string, value: unknown) => ({ type: 'where', field, op, value }),
  limit: (n: number) => ({ type: 'limit', n }),
}));

vi.mock('firebase/storage', () => ({}));

import { DISCOVER_LIMIT, discoverConstraints, isDiscoverKind, refineResults } from './discoverService';

describe('discoverService', () => {
  it('always asks for public items only, capped', () => {
    expect(discoverConstraints('')).toEqual([
      { type: 'where', field: 'visibility', op: '==', value: 'public' },
      { type: 'limit', n: DISCOVER_LIMIT },
    ]);
  });

  it('searches by the longest word typed, accents and case ignored', () => {
    expect(discoverConstraints('Los VERBOS irregulares')).toContainEqual({
      type: 'where',
      field: 'searchTokens',
      op: 'array-contains',
      value: 'irregulares',
    });
    expect(discoverConstraints('Café')).toContainEqual(
      expect.objectContaining({ field: 'searchTokens', value: 'cafe' }),
    );
  });

  it('narrows to one author', () => {
    expect(discoverConstraints('', 'u9')).toContainEqual({
      type: 'where',
      field: 'ownerId',
      op: '==',
      value: 'u9',
    });
  });

  it('keeps what matches every word, newest first', () => {
    const items = [
      { title: 'Spanish verbs', updatedAt: 1 },
      { title: 'Spanish food', updatedAt: 3 },
      { title: 'Irregular Spanish verbs', updatedAt: 2 },
    ];
    expect(refineResults(items, 'span verb').map((i) => i.title)).toEqual([
      'Irregular Spanish verbs',
      'Spanish verbs',
    ]);
    expect(refineResults(items, '').map((i) => i.updatedAt)).toEqual([3, 2, 1]);
  });

  it('knows its kinds', () => {
    expect(isDiscoverKind('tests')).toBe(true);
    expect(isDiscoverKind('people')).toBe(false);
  });
});
