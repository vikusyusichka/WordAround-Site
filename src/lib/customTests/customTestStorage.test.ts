import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase', () => ({ db: { __db: true }, storage: {} }));
vi.mock('firebase/storage', () => ({}));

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
    updateDoc: vi.fn().mockResolvedValue(undefined),
    collection: vi.fn((_db: unknown, ...segs: string[]) => ({ path: segs.join('/') })),
    doc: vi.fn((_db: unknown, ...segs: string[]) => ({ path: segs.join('/') })),
  };
});

vi.mock('firebase/firestore', () => fs);

import { saveTest, setTestVisibility, testFromFirestore } from './customTestStorage';
import { testVisibility, type CustomTest } from './model';

const test: CustomTest = {
  id: 't1',
  ownerId: 'u1',
  ownerName: 'Vika',
  title: 'Reading practice B1',
  description: '',
  languageId: 'english',
  timeLimitMinutes: null,
  sections: [],
  createdAt: 1_000,
  updatedAt: 2_000,
};

describe('own tests: who can open them', () => {
  beforeEach(() => {
    fs.setDoc.mockClear();
    fs.updateDoc.mockClear();
  });

  it('a test from before the setting works by link, as it always did', () => {
    expect(testVisibility(test)).toBe('link');
    expect(testVisibility({ visibility: 'private' })).toBe('private');
  });

  it('reads a valid visibility and ignores anything else', () => {
    expect(testFromFirestore({ visibility: 'public' }, 't1').visibility).toBe('public');
    expect(testFromFirestore({ visibility: 'everyone' }, 't1')).not.toHaveProperty('visibility');
    expect(testFromFirestore({}, 't1')).not.toHaveProperty('visibility');
  });

  it('saving keeps the visibility and the search words of the title', async () => {
    await saveTest({ ...test, visibility: 'public' });
    const [ref, data] = fs.setDoc.mock.calls[0] as [{ path: string }, Record<string, unknown>];
    expect(ref.path).toBe('customTests/t1');
    expect(data.visibility).toBe('public');
    expect(data.searchTokens).toEqual(expect.arrayContaining(['re', 'reading', 'b1']));
  });

  it('changing who can open it writes only that and the search words', async () => {
    await setTestVisibility(test, 'private');
    expect(fs.updateDoc).toHaveBeenCalledWith(
      { path: 'customTests/t1' },
      { visibility: 'private', searchTokens: expect.arrayContaining(['practice']) },
    );
  });
});
