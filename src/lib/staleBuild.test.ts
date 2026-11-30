import { beforeEach, describe, expect, it } from 'vitest';

import {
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

  it('reloads the first time and records when', () => {
    const storage = memoryStorage();
    expect(claimStaleBuildReload(storage, 1_000_000)).toBe(true);
    expect(storage.getItem(STALE_RELOAD_KEY)).toBe('1000000');
  });

  it('gives the same answer for the rest of the page load', () => {
    const storage = memoryStorage();
    expect(claimStaleBuildReload(storage, 1_000_000)).toBe(true);
    expect(claimStaleBuildReload(storage, 1_000_001)).toBe(true);
  });

  it('does not reload again straight after a reload that did not help', () => {
    const storage = memoryStorage();
    claimStaleBuildReload(storage, 1_000_000);
    resetStaleBuildDecision(); // the page reloaded
    expect(claimStaleBuildReload(storage, 1_000_000 + 2_000)).toBe(false);
  });

  it('reloads again for a later deploy', () => {
    const storage = memoryStorage();
    claimStaleBuildReload(storage, 1_000_000);
    resetStaleBuildDecision();
    expect(claimStaleBuildReload(storage, 1_000_000 + STALE_RELOAD_WINDOW_MS + 1)).toBe(true);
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
    expect(claimStaleBuildReload(broken, 1_000_000)).toBe(false);
  });
});
