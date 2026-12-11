/* The Worker said no: a free account went over its daily cap, or a Premium
   account over its fair-use cap (402 { error: "limit", kind }). The request
   code reports it here and premiumStore opens the limit prompt, so aiClient
   does not have to know about the store. */
import { isAllowanceKind, type AllowanceKind } from '@/lib/premium/allowance';

type Listener = (kind: AllowanceKind) => void;

const listeners = new Set<Listener>();

export const onServerLimit = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const signalServerLimit = (kind: unknown): void => {
  const known: AllowanceKind = isAllowanceKind(kind) ? kind : 'ai';
  listeners.forEach((listener) => listener(known));
};

/** True when a Worker response body is the limit answer. */
export const isLimitBody = (body: unknown): body is { error: 'limit'; kind?: unknown } =>
  typeof body === 'object' && body !== null && (body as { error?: unknown }).error === 'limit';
