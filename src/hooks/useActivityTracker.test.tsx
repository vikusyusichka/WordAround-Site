import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const route = vi.hoisted(() => ({ pathname: '/sets/s1' }));
vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => string }) =>
    select({ location: { pathname: route.pathname } }),
}));
const session = vi.hoisted(() => ({ uid: 'u1' as string | null }));
vi.mock('@/hooks/useUid', () => ({ useUid: () => session.uid }));
const store = vi.hoisted(() => ({
  saveActivityTime: vi.fn().mockResolvedValue(true),
  registerActivityFlush: vi.fn(() => () => {}),
  EXERCISE_LOGGED_EVENT: 'wa:exercise-logged',
}));
vi.mock('@/lib/activity/activityStore', () => store);

import { SAVE_EVERY_MS, useActivityTracker } from './useActivityTracker';
import { TICK_MS } from '@/lib/activity/activityClock';

const T0 = new Date(2026, 11, 3, 10, 0, 0).getTime();

/** Everything saved so far, added up by area. */
const savedByArea = () => {
  const totals: Record<string, number> = {};
  for (const [, time] of store.saveActivityTime.mock.calls as [string, Record<string, Record<string, number>>][]) {
    for (const areas of Object.values(time)) {
      for (const [area, s] of Object.entries(areas)) totals[area] = (totals[area] ?? 0) + s;
    }
  }
  return totals;
};

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
};

/** Move the clock on, clicking every 30 s so the time counts. */
const useFor = (ms: number) => {
  for (let spent = 0; spent < ms; spent += 30_000) {
    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
      vi.advanceTimersByTime(Math.min(30_000, ms - spent));
    });
  }
};

describe('useActivityTracker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    store.saveActivityTime.mockClear();
    route.pathname = '/sets/s1';
    session.uid = 'u1';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves time in use every two minutes', () => {
    renderHook(() => useActivityTracker());
    useFor(SAVE_EVERY_MS);
    expect(store.saveActivityTime).toHaveBeenCalledTimes(1);
    expect(store.saveActivityTime.mock.calls[0][0]).toBe('u1');
    expect(savedByArea().cards).toBe(SAVE_EVERY_MS / 1000);
  });

  it('stops counting when nobody touches it', () => {
    const { unmount } = renderHook(() => useActivityTracker());
    act(() => {
      vi.advanceTimersByTime(10 * 60_000);
    });
    unmount();
    expect(savedByArea().cards).toBe(120);
  });

  it('saves at once when the tab is hidden, and counts nothing while hidden', () => {
    renderHook(() => useActivityTracker());
    useFor(30_000);
    act(() => setVisibility('hidden'));
    expect(savedByArea().cards).toBe(30);
    act(() => {
      vi.advanceTimersByTime(5 * 60_000);
    });
    act(() => setVisibility('visible'));
    useFor(TICK_MS);
    act(() => setVisibility('hidden'));
    expect(savedByArea().cards).toBe(30 + TICK_MS / 1000);
  });

  it('books time to the page it was spent on', () => {
    const { rerender, unmount } = renderHook(() => useActivityTracker());
    useFor(60_000);
    route.pathname = '/practice/speaking/debate';
    rerender();
    useFor(30_000);
    unmount();
    expect(savedByArea()).toEqual({ cards: 60, speaking: 30 });
  });

  it('saves the time so far on opening My stats, so it is there to read', () => {
    const { rerender } = renderHook(() => useActivityTracker());
    useFor(45_000);
    expect(store.saveActivityTime).not.toHaveBeenCalled();
    route.pathname = '/stats';
    rerender();
    expect(store.saveActivityTime).toHaveBeenCalledTimes(1);
    expect(savedByArea()).toEqual({ cards: 45 });
  });

  /* QA: a teacher saw a 1-second test next to 0 s in the app. */
  it('saves the time so far as soon as an exercise is logged', () => {
    renderHook(() => useActivityTracker());
    useFor(20_000);
    expect(store.saveActivityTime).not.toHaveBeenCalled();
    act(() => {
      window.dispatchEvent(new Event(store.EXERCISE_LOGGED_EVENT));
    });
    expect(store.saveActivityTime).toHaveBeenCalledTimes(1);
    expect(savedByArea()).toEqual({ cards: 20 });
  });

  it('does nothing signed out', () => {
    session.uid = null;
    const { unmount } = renderHook(() => useActivityTracker());
    useFor(SAVE_EVERY_MS);
    unmount();
    expect(store.saveActivityTime).not.toHaveBeenCalled();
  });
});
