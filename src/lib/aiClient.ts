/* Shared client for the Cloudflare Worker AI proxy. Every AI feature in
   Phases 4-7 goes through this file — one place to own the request/response
   contract, timeout, and error shape. Web port of iOS GeminiEssayAPIClient's
   `requestJSON` (minus the essay-specific plumbing). */
import { env } from '@/lib/env';
import { cleanJSONText } from '@/lib/aiTextCleaner';
import { fetchWithTimeout, FetchTimeoutError } from '@/lib/fetchWithTimeout';
import { isLimitBody, signalServerLimit } from '@/lib/premium/limitSignal';
import { workerHeaders } from '@/lib/workerAuth';

const DEFAULT_TIMEOUT_MS = 45_000;

export interface WorkerRequest {
  prompt: string;
  /** Selects the provider chain server-side (e.g. `essay_generation` →
      the "analysis" chain). Missing/unknown tasks default to analysis. */
  task: string;
  /** `application/json` asks the model to return raw JSON; omit for prose. */
  responseMimeType?: 'application/json';
}

/** Error thrown by aiClient. `code` mirrors the FirebaseError convention used
    elsewhere in the app (see authService), so callers can branch on it. */
export interface AIClientError extends Error {
  code:
    | 'ai/timeout'
    | 'ai/network'
    | 'ai/server-error'
    | 'ai/empty-response'
    | 'ai/malformed-json'
    /** The Worker turned the request down over a daily or fair-use limit;
        the limit prompt is already open. */
    | 'ai/limit';
  status?: number;
}

const makeError = (code: AIClientError['code'], message: string, status?: number): AIClientError =>
  Object.assign(new Error(message), { code, status }) as AIClientError;

interface WorkerResponse {
  text?: string;
  error?: string;
  providerUsed?: string;
  fallbackUsed?: boolean;
}

/** Low-level: POST to the worker and return raw `text`. Throws AIClientError
    on any failure. The caller may pass their own signal (e.g. useEffect
    cleanup); the timeout applies on top of it. */
export const generateText = async (
  req: WorkerRequest,
  signal?: AbortSignal,
): Promise<string> => {
  let response: Response;
  try {
    response = await fetchWithTimeout(
      env.aiWorkerUrl,
      {
        method: 'POST',
        headers: await workerHeaders({ 'Content-Type': 'application/json', Accept: 'application/json' }),
        body: JSON.stringify(req),
      },
      { timeoutMs: DEFAULT_TIMEOUT_MS, signal },
    );
  } catch (e) {
    if (e instanceof FetchTimeoutError) {
      throw makeError('ai/timeout', `AI request timed out after ${DEFAULT_TIMEOUT_MS}ms`);
    }
    throw makeError('ai/network', e instanceof Error ? e.message : 'Network error');
  }

  let envelope: WorkerResponse;
  try {
    envelope = (await response.json()) as WorkerResponse;
  } catch {
    if (!response.ok) {
      throw makeError('ai/server-error', `Server returned ${response.status}`, response.status);
    }
    throw makeError('ai/malformed-json', 'Server response was not valid JSON');
  }

  /* Over a limit the Worker counts itself: the limit prompt opens wherever
     the request came from (premiumStore listens). */
  if (response.status === 402 && isLimitBody(envelope)) {
    signalServerLimit(envelope.kind);
    throw makeError('ai/limit', 'AI limit reached', 402);
  }

  if (!response.ok) {
    throw makeError(
      'ai/server-error',
      envelope.error?.trim() || `Server returned ${response.status}`,
      response.status,
    );
  }

  if (envelope.error) {
    throw makeError('ai/server-error', envelope.error);
  }

  const text = envelope.text?.trim() ?? '';
  if (text.length === 0) throw makeError('ai/empty-response', 'AI returned an empty response');

  return text;
};

/** JSON-typed: runs `generateText` → `cleanJSONText` → `JSON.parse<T>`.
    Sets responseMimeType to application/json when the caller didn't. */
export const generateJSON = async <T>(
  req: WorkerRequest,
  signal?: AbortSignal,
): Promise<T> => {
  const rawText = await generateText(
    { responseMimeType: 'application/json', ...req },
    signal,
  );
  const cleaned = cleanJSONText(rawText);
  try {
    return JSON.parse(cleaned) as T;
  } catch (e) {
    throw makeError(
      'ai/malformed-json',
      `AI returned data that could not be parsed: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
};
