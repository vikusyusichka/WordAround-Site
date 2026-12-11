import { beforeEach, describe, expect, it } from 'vitest';

import {
  STALE_RELOAD_DELAYS_MS,
  STALE_RELOAD_KEY,
  STALE_RELOAD_WINDOW_MS,
  claimStaleBuildReload,
  isStaleBuildError,
  resetStaleBuildDecision,
} from './staleBuild';

const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe('isStaleBuildError', () => {
  it('recognises a missing code file in every browser', () => {
    expect(
      isStaleBuildError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://wordaround-site.pages.dev/assets/_authed-CedEYDSJ.js',
        ),
      ),
    ).toBe(true);
    expect(isStaleBuildError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isStaleBuildError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isStaleBuildError(new Error('Unable to preload CSS for /assets/x.css'))).toBe(true);
  });

  it('leaves every other error alone', () => {
    expect(isStaleBuildError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isStaleBuildError(undefined)).toBe(false);
    expect(isStaleBuildError({ message: 'Failed to fetch dynamically imported module' })).toBe(false);
  });
});

describe('claimStaleBuildReload', () => {
  beforeEach(() => resetStaleBuildDecision());

  /* Each failed page load asks once; the page then reloads after the delay. */
  const failUntilGivenUp = (storage: ReturnType<typeof memoryStorage>, start: number) => {
    const delays: (number | null)[] = [];
    let now = start;
    for (let i = 0; i < 6; i++) {
      resetStaleBuildDecision();
      const delay = claimStaleBuildReload(storage, now);
      delays.push(delay);
      if (delay === null) break;
      now += delay + 1_500; // the reload itself takes a moment
    }
    return delays;
  };

  it('reloads at once the first time and records when', () => {
    const storage = memoryStorage();
    expect(claimStaleBuildReload(storage, 1_000_000)).toBe(0);
    expect(storage.getItem(STALE_RELOAD_KEY)).toBe('1000000:1');
  });

  it('gives the same answer for the rest of the page load', () => {
    const storage = memoryStorage();
    expect(claimStaleBuildReload(storage, 1_000_000)).toBe(0);
    expect(claimStaleBuildReload(storage, 1_000_001)).toBe(0);
  });

  /* QA: right after a deploy one reload was not enough — the new file had
     not reached this edge yet, and the error showed. */
  it('tries again with longer pauses while the deploy spreads, then gives up', () => {
    expect(failUntilGivenUp(memoryStorage(), 1_000_000)).toEqual([...STALE_RELOAD_DELAYS_MS, null]);
  });

  it('a reload that works ends the series; a later deploy starts a new one', () => {
    const storage = memoryStorage();
    claimStaleBuildReload(storage, 1_000_000);
    resetStaleBuildDecision();
    expect(claimStaleBuildReload(storage, 1_000_000 + STALE_RELOAD_WINDOW_MS + 1)).toBe(0);
  });

  it('counts a record from before tries were counted as one reload', () => {
    const storage = memoryStorage();
    storage.setItem(STALE_RELOAD_KEY, '1000000');
    expect(claimStaleBuildReload(storage, 1_002_000)).toBe(STALE_RELOAD_DELAYS_MS[1]);
  });

  it('does not reload when there is nowhere to record the attempt', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(claimStaleBuildReload(broken, 1_000_000)).toBeNull();
  });
});
