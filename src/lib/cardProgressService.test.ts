import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
  }
  return {
    Timestamp,
    setDoc: vi.fn().mockResolvedValue(undefined),
    getDoc: vi.fn(),
    deleteDoc: vi.fn().mockResolvedValue(undefined),
    collection: vi.fn((_db: unknown, ...segs: string[]) => ({ path: segs.join('/') })),
    doc: vi.fn((parent: { path: string }, ...segs: string[]) => ({ path: [parent.path, ...segs].join('/') })),
  };
});

vi.mock('firebase/firestore', () => fs);

import {
  cancelProgressSave,
  fetchCardProgress,
  flushProgressSaves,
  hasPendingProgressSave,
  parseStatuses,
  queueProgressSave,
} from './cardProgressService';

const PATH = 'users/u1/flashcardSets/s1/progress/cards';

describe('cardProgressService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fs.setDoc.mockClear();
    fs.deleteDoc.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the statuses map under the set, keeping only valid entries', async () => {
    fs.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ statuses: { a: 'mastered', b: 'learning', c: 'bogus', d: 3 } }),
    });
    expect(await fetchCardProgress('u1', 's1')).toEqual({ a: 'mastered', b: 'learning' });
    expect(fs.getDoc.mock.calls[0][0]).toEqual({ path: PATH });
  });

  it('reads a missing document as no progress', async () => {
    fs.getDoc.mockResolvedValueOnce({ exists: () => false, data: () => undefined });
    expect(await fetchCardProgress('u1', 's1')).toEqual({});
    expect(parseStatuses(null)).toEqual({});
  });

  it('collects a burst of answers into ONE write of the latest map', async () => {
    queueProgressSave('u1', 's1', { a: 'mastered' });
    queueProgressSave('u1', 's1', { a: 'mastered', b: 'learning' });
    queueProgressSave('u1', 's1', { a: 'mastered', b: 'learning', c: 'mastered' });
    expect(fs.setDoc).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fs.setDoc).toHaveBeenCalledOnce();
    const [ref, data] = fs.setDoc.mock.calls[0];
    expect(ref).toEqual({ path: PATH });
    expect(data.statuses).toEqual({ a: 'mastered', b: 'learning', c: 'mastered' });
  });

  it('writes the whole map, so a cleared set is cleared on the server too', async () => {
    queueProgressSave('u1', 's1', {});
    await vi.advanceTimersByTimeAsync(1000);
    expect(fs.setDoc.mock.calls[0][1].statuses).toEqual({});
  });

  it('keeps sets apart', async () => {
    queueProgressSave('u1', 's1', { a: 'mastered' });
    queueProgressSave('u1', 's2', { x: 'learning' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(fs.setDoc).toHaveBeenCalledTimes(2);
  });

  it('sends anything waiting at once when the page is left', async () => {
    queueProgressSave('u1', 's1', { a: 'mastered' });
    expect(hasPendingProgressSave('u1', 's1')).toBe(true);
    window.dispatchEvent(new Event('pagehide'));
    await Promise.resolve();
    expect(fs.setDoc).toHaveBeenCalledOnce();
    expect(hasPendingProgressSave('u1', 's1')).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fs.setDoc).toHaveBeenCalledOnce();
  });

  it('flushProgressSaves sends now', async () => {
    queueProgressSave('u1', 's1', { a: 'learning' });
    await flushProgressSaves();
    expect(fs.setDoc).toHaveBeenCalledOnce();
  });

  it('cancelling drops a waiting save, so a deleted set cannot get its progress back', async () => {
    queueProgressSave('u1', 's1', { a: 'mastered' });
    cancelProgressSave('u1', 's1');
    await vi.advanceTimersByTimeAsync(1000);
    expect(hasPendingProgressSave('u1', 's1')).toBe(false);
    expect(fs.setDoc).not.toHaveBeenCalled();
  });
});
