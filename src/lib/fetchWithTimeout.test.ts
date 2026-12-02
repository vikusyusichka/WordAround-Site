import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchWithTimeout, FetchTimeoutError } from '@/lib/fetchWithTimeout';

/* A fetch that never answers on its own and rejects like the browser does
   when its signal aborts. */
const hangingFetch = () =>
  vi.fn((_url: string, init?: RequestInit) =>
    new Promise<Response>((_, reject) => {
      const fail = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
      if (init?.signal?.aborted) fail();
      else init?.signal?.addEventListener('abort', fail);
    }),
  );

describe('fetchWithTimeout', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('returns the response and clears its timer', async () => {
    const response = new Response('{}');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    await expect(fetchWithTimeout('https://x.test', {}, { timeoutMs: 1000 })).resolves.toBe(response);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not abort the request after it has answered', async () => {
    let seenSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        seenSignal = init?.signal ?? undefined;
        return Promise.resolve(new Response('{}'));
      }),
    );
    await fetchWithTimeout('https://x.test', {}, { timeoutMs: 1000 });
    vi.advanceTimersByTime(5000);
    expect(seenSignal?.aborted).toBe(false);
  });

  it('throws FetchTimeoutError when the deadline passes', async () => {
    vi.stubGlobal('fetch', hangingFetch());
    const pending = fetchWithTimeout('https://x.test', {}, { timeoutMs: 1000 });
    const assertion = expect(pending).rejects.toBeInstanceOf(FetchTimeoutError);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it("passes the caller's own abort through as an AbortError", async () => {
    vi.stubGlobal('fetch', hangingFetch());
    const controller = new AbortController();
    const pending = fetchWithTimeout('https://x.test', {}, { timeoutMs: 1000, signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('aborts at once when the caller signal is already aborted', async () => {
    vi.stubGlobal('fetch', hangingFetch());
    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchWithTimeout('https://x.test', {}, { timeoutMs: 1000, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
