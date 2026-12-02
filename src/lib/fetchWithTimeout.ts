/* One `fetch` with a deadline and an optional caller signal — the plumbing
   every Worker / third-party call in the app needs. It used to be copied into
   each service, and three of those copies (aiClient, grammarCheck,
   essayAssistance) never cleared their timer: 45 s after the request started
   it still fired and aborted the controller, cutting off a response body that
   was still being read.

   The deadline covers the request up to the response headers, as every copy
   did. Once `fetch` settles, the timer and the listener on the caller's
   signal are both removed. */

/** Thrown instead of the raw AbortError when the deadline (not the caller)
    cancelled the request, so callers can tell "too slow" from "cancelled". */
export class FetchTimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    super(`Request timed out after ${timeoutMs}ms`);
    this.name = 'FetchTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export interface FetchWithTimeoutOptions {
  timeoutMs: number;
  /** The caller's own cancellation (e.g. an effect cleanup). */
  signal?: AbortSignal;
}

export const fetchWithTimeout = async (
  input: string,
  init: Omit<RequestInit, 'signal'>,
  { timeoutMs, signal }: FetchWithTimeoutOptions,
): Promise<Response> => {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) throw new FetchTimeoutError(timeoutMs);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
};
