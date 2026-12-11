/* Paying for Premium. Paddle is the seller of record: it shows the card form,
   charges, works out VAT, sends receipts and runs the "manage subscription"
   page. The site never sees a card number.

   Everything that decides who has Premium happens in the Worker:
     GET  /api/billing/status    → what this account has now
     POST /api/billing/checkout  → a Paddle transaction for this account
                                   (with the free month if it has not had one)
     POST /api/billing/portal    → a link to the account's Paddle page
   Paddle tells the Worker about every change by webhook; the browser only
   asks. The Firebase ID token says who is asking, so it is sent on every one
   of these calls (unlike AI calls, where it depends on a switch). */
import { getAuth } from 'firebase/auth';

import { env } from '@/lib/env';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';
import { isBillingPlan, type BillingPlan } from '@/lib/premium/plans';

export type SubscriptionStatus =
  | 'none'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'paused'
  | 'canceled';

const STATUSES: SubscriptionStatus[] = ['none', 'trialing', 'active', 'past_due', 'paused', 'canceled'];

export interface BillingStatus {
  /** The Worker's verdict: AI runs on the Premium models for this account. */
  premium: boolean;
  status: SubscriptionStatus;
  plan: BillingPlan | null;
  /** Epoch millis; set while the free month runs. */
  trialEndsAt: number | null;
  /** Epoch millis of the next charge, or of the end when it will not renew. */
  renewsAt: number | null;
  /** Cancelled, still Premium until `renewsAt`. */
  cancelAtPeriodEnd: boolean;
  /** This account has not had its free month yet. */
  trialAvailable: boolean;
}

export const FREE_STATUS: BillingStatus = {
  premium: false,
  status: 'none',
  plan: null,
  trialEndsAt: null,
  renewsAt: null,
  cancelAtPeriodEnd: false,
  trialAvailable: true,
};

export class BillingError extends Error {
  code: 'signed-out' | 'network' | 'server' | 'checkout-unavailable';
  constructor(code: BillingError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

const millisOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

/** Whatever the Worker sends, a well-formed status comes out; anything
    missing or odd counts as "no subscription". */
export const parseBillingStatus = (raw: unknown): BillingStatus => {
  if (typeof raw !== 'object' || raw === null) return FREE_STATUS;
  const data = raw as Record<string, unknown>;
  const status = STATUSES.includes(data.status as SubscriptionStatus)
    ? (data.status as SubscriptionStatus)
    : 'none';
  return {
    premium: data.premium === true,
    status,
    plan: isBillingPlan(data.plan) ? data.plan : null,
    trialEndsAt: millisOrNull(data.trialEndsAt),
    renewsAt: millisOrNull(data.renewsAt),
    cancelAtPeriodEnd: data.cancelAtPeriodEnd === true,
    trialAvailable: data.trialAvailable !== false,
  };
};

const authHeaders = async (): Promise<Record<string, string>> => {
  const user = getAuth().currentUser;
  if (!user) throw new BillingError('signed-out', 'Sign in to continue.');
  try {
    return { Authorization: `Bearer ${await user.getIdToken()}` };
  } catch {
    throw new BillingError('network', 'Could not reach the server. Check your connection.');
  }
};

const callWorker = async (
  path: string,
  init: { method: 'GET' | 'POST'; body?: unknown },
  signal?: AbortSignal,
): Promise<unknown> => {
  const headers: Record<string, string> = { Accept: 'application/json', ...(await authHeaders()) };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetchWithTimeout(
      `${env.aiWorkerUrl}${path}`,
      {
        method: init.method,
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      },
      { timeoutMs: 20_000, signal },
    );
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError' && signal?.aborted) throw e;
    throw new BillingError('network', 'Could not reach the server. Check your connection.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (body as { error?: unknown } | null)?.error;
    throw new BillingError(
      'server',
      typeof message === 'string' && message ? message : `Server returned ${response.status}`,
    );
  }
  return body;
};

export const fetchBillingStatus = async (signal?: AbortSignal): Promise<BillingStatus> =>
  parseBillingStatus(await callWorker('/api/billing/status', { method: 'GET' }, signal));

/* ── Paddle.js ─────────────────────────────────────────────────────────────
   Loaded from Paddle's own address only when someone opens the checkout, so
   the rest of the site never downloads it. Only the calls used here are
   typed. */

interface PaddleEvent {
  name?: string;
}

interface PaddleGlobal {
  Environment: { set: (environment: 'sandbox' | 'production') => void };
  Initialize: (options: { token: string; eventCallback?: (event: PaddleEvent) => void }) => void;
  Checkout: {
    open: (options: {
      transactionId: string;
      settings?: { displayMode?: 'overlay'; locale?: string; theme?: 'light' | 'dark' };
    }) => void;
  };
}

declare global {
  interface Window {
    Paddle?: PaddleGlobal;
  }
}

const PADDLE_SCRIPT = 'https://cdn.paddle.com/paddle/v2/paddle.js';

let paddleReady: Promise<PaddleGlobal> | null = null;

/** The current checkout's listener: Paddle takes one event callback at
    Initialize, so it forwards to whichever checkout is open. */
let checkoutListener: ((event: PaddleEvent) => void) | null = null;

const loadPaddle = (): Promise<PaddleGlobal> => {
  if (paddleReady) return paddleReady;
  const token = import.meta.env.VITE_PADDLE_CLIENT_TOKEN as string | undefined;
  if (!token) {
    return Promise.reject(
      new BillingError('checkout-unavailable', 'Payment is not set up on this site yet.'),
    );
  }
  paddleReady = new Promise<PaddleGlobal>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = PADDLE_SCRIPT;
    script.async = true;
    script.onload = () => {
      const paddle = window.Paddle;
      if (!paddle) {
        reject(new BillingError('checkout-unavailable', 'The payment window did not load.'));
        return;
      }
      paddle.Environment.set(
        import.meta.env.VITE_PADDLE_ENV === 'production' ? 'production' : 'sandbox',
      );
      paddle.Initialize({ token, eventCallback: (event) => checkoutListener?.(event) });
      resolve(paddle);
    };
    script.onerror = () =>
      reject(new BillingError('network', 'The payment window did not load. Check your connection.'));
    document.head.appendChild(script);
  }).catch((e: unknown) => {
    paddleReady = null; // a later click tries again
    throw e;
  });
  return paddleReady;
};

export type CheckoutOutcome = 'completed' | 'closed';

/** Opens Paddle's payment window for `plan`. Resolves once the buyer has paid
    (or started the free month) or closed the window. */
export const startCheckout = async (
  plan: BillingPlan,
  options: { locale?: string; theme?: 'light' | 'dark' } = {},
): Promise<CheckoutOutcome> => {
  const [paddle, body] = await Promise.all([
    loadPaddle(),
    callWorker('/api/billing/checkout', { method: 'POST', body: { plan } }),
  ]);
  const transactionId = (body as { transactionId?: unknown } | null)?.transactionId;
  if (typeof transactionId !== 'string' || !transactionId) {
    throw new BillingError('server', 'The server did not start the payment.');
  }
  return new Promise<CheckoutOutcome>((resolve) => {
    let completed = false;
    checkoutListener = (event) => {
      if (event.name === 'checkout.completed') completed = true;
      if (event.name === 'checkout.closed') {
        checkoutListener = null;
        resolve(completed ? 'completed' : 'closed');
      }
    };
    paddle.Checkout.open({
      transactionId,
      settings: { displayMode: 'overlay', locale: options.locale, theme: options.theme },
    });
  });
};

/** Paddle's page for this account's subscription: cancel, switch plan, change
    the card, download invoices. */
export const openManageSubscription = async (): Promise<void> => {
  const body = await callWorker('/api/billing/portal', { method: 'POST', body: {} });
  const url = (body as { url?: unknown } | null)?.url;
  if (typeof url !== 'string' || !url.startsWith('https://')) {
    throw new BillingError('server', 'The server did not return the subscription page.');
  }
  window.location.assign(url);
};
