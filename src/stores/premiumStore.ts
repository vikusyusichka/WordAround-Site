/* Premium status and the free plan's counts.

   Two ways Premium is decided, picked by VITE_BILLING_ENABLED
   (lib/premium/billingFlag.ts):
   - off — TEST MODE: Premium is a switch in Profile, kept in this browser for
     the signed-in account. No payment.
   - on — Premium is what the Worker says the account's subscription gives
     (`billing`, filled by useBillingSync from GET /api/billing/status). The
     switch is ignored. The Worker also enforces the limits itself and picks
     the paid AI models only for real subscribers, so nothing here can be got
     round to get them.
   The counts of AI actions are kept in this browser either way: they drive
   the "N left" hints and the limit prompt.

   Call sites use the three helpers at the bottom, not the store:
     if (!allowAI('ai')) return;   // before the AI call; opens the prompt
     …the AI call…
     countAI('ai');                // after it succeeded */
import { create } from 'zustand';

import type { BillingStatus } from '@/lib/billing';
import {
  FREE_TRANSCRIPTION_MAX_SECONDS,
  isAllowanceKind,
  pruneUsage,
  remainingCount,
  type AllowanceKind,
  type UsageEntry,
} from '@/lib/premium/allowance';
import { billingEnabled } from '@/lib/premium/billingFlag';
import { onServerLimit } from '@/lib/premium/limitSignal';
import { useSessionStore } from '@/stores/sessionStore';

export const PREMIUM_ACCOUNTS_KEY = 'wa.premium.testAccounts';
export const PREMIUM_USAGE_KEY = 'wa.premium.usage';

/** `too-long` — the file is over the free plan's transcription length.
    `fair-use` — a Premium account went over the Worker's hidden cap. */
export type LimitReason = 'used-up' | 'too-long' | 'fair-use';

export interface LimitPrompt {
  kind: AllowanceKind;
  reason: LimitReason;
}

type UsageByAccount = Record<string, UsageEntry[]>;

const readJSON = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
};

const writeJSON = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode / quota — the switch still works for this visit */
  }
};

const readAccounts = (): string[] => {
  const parsed = readJSON(PREMIUM_ACCOUNTS_KEY);
  return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
};

const isUsageEntry = (value: unknown): value is UsageEntry =>
  typeof value === 'object' &&
  value !== null &&
  isAllowanceKind((value as UsageEntry).kind) &&
  typeof (value as UsageEntry).at === 'number';

const readUsage = (): UsageByAccount => {
  const parsed = readJSON(PREMIUM_USAGE_KEY);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
  const out: UsageByAccount = {};
  for (const [uid, entries] of Object.entries(parsed as Record<string, unknown>)) {
    if (Array.isArray(entries)) out[uid] = entries.filter(isUsageEntry);
  }
  return out;
};

interface PremiumState {
  /** Test switch (billing off). */
  premiumAccounts: string[];
  /** What the Worker reported per account (billing on). Not stored: it is
      asked again on every visit. */
  billing: Record<string, BillingStatus>;
  usage: UsageByAccount;
  prompt: LimitPrompt | null;
  setPremium: (uid: string, on: boolean) => void;
  setBilling: (uid: string, status: BillingStatus) => void;
  record: (uid: string, kind: AllowanceKind, at?: number) => void;
  /** Test aid: forget today's (and this week's) counts for the account. */
  resetUsage: (uid: string) => void;
  /** After the account is deleted: nothing of it stays in this browser. */
  forgetAccount: (uid: string) => void;
  showPrompt: (prompt: LimitPrompt) => void;
  dismissPrompt: () => void;
}

export const usePremiumStore = create<PremiumState>((set, get) => ({
  premiumAccounts: readAccounts(),
  billing: {},
  usage: readUsage(),
  prompt: null,

  setPremium: (uid, on) => {
    const others = get().premiumAccounts.filter((id) => id !== uid);
    const premiumAccounts = on ? [...others, uid] : others;
    writeJSON(PREMIUM_ACCOUNTS_KEY, premiumAccounts);
    /* Turning Premium on answers an open "limit reached" prompt. */
    set({ premiumAccounts, prompt: on ? null : get().prompt });
  },

  setBilling: (uid, status) => {
    const prompt = get().prompt;
    set({
      billing: { ...get().billing, [uid]: status },
      /* A subscription that just started answers an open free-plan prompt. */
      prompt: status.premium && prompt?.reason !== 'fair-use' ? null : prompt,
    });
  },

  record: (uid, kind, at = Date.now()) => {
    const current = get().usage;
    const entries = pruneUsage([...(current[uid] ?? []), { kind, at }], at);
    const usage = { ...current, [uid]: entries };
    writeJSON(PREMIUM_USAGE_KEY, usage);
    set({ usage });
  },

  resetUsage: (uid) => {
    const usage = { ...get().usage };
    delete usage[uid];
    writeJSON(PREMIUM_USAGE_KEY, usage);
    set({ usage });
  },

  forgetAccount: (uid) => {
    get().setPremium(uid, false);
    get().resetUsage(uid);
    const billing = { ...get().billing };
    delete billing[uid];
    set({ billing, prompt: null });
  },

  showPrompt: (prompt) => set({ prompt }),
  dismissPrompt: () => set({ prompt: null }),
}));

const signedInUid = (): string | null => {
  const s = useSessionStore.getState().state;
  return s.kind === 'authenticated' ? s.user.uid : null;
};

/** Premium from the state given — shared by the helpers below and the
    usePremium hook's selector, so both always agree. */
export const premiumIn = (
  state: Pick<PremiumState, 'premiumAccounts' | 'billing'>,
  uid: string | null,
): boolean => {
  if (uid === null) return false;
  return billingEnabled() ? state.billing[uid]?.premium === true : state.premiumAccounts.includes(uid);
};

export const hasPremium = (uid: string | null): boolean =>
  premiumIn(usePremiumStore.getState(), uid);

/* The Worker turned a request down over a limit. For a Premium account that
   is the hidden fair-use cap, not the free plan. */
onServerLimit((kind) => {
  usePremiumStore
    .getState()
    .showPrompt({ kind, reason: hasPremium(signedInUid()) ? 'fair-use' : 'used-up' });
});

/** Premium for whoever is signed in now. */
export const isPremiumAccount = (): boolean => hasPremium(signedInUid());

/** Whether one more `kind` action is allowed right now, without any prompt —
    for places that fall back quietly (speaking feedback). */
export const hasAIAllowance = (kind: AllowanceKind): boolean => {
  const uid = signedInUid();
  /* AI features all sit behind sign-in; with no account there is nothing to
     count against, so nothing is blocked here. */
  if (!uid || hasPremium(uid)) return true;
  return remainingCount(usePremiumStore.getState().usage[uid] ?? [], kind, Date.now()) > 0;
};

/** Before an AI action. True when it may go ahead; when the free allowance is
    used up, opens the Premium prompt and returns false. */
export const allowAI = (kind: AllowanceKind): boolean => {
  if (hasAIAllowance(kind)) return true;
  usePremiumStore.getState().showPrompt({ kind, reason: 'used-up' });
  return false;
};

/** Before transcribing a file: the free plan also caps its length. */
export const allowTranscription = (durationSeconds: number): boolean => {
  if (hasPremium(signedInUid())) return true;
  if (durationSeconds > FREE_TRANSCRIPTION_MAX_SECONDS) {
    usePremiumStore.getState().showPrompt({ kind: 'transcription', reason: 'too-long' });
    return false;
  }
  return allowAI('transcription');
};

/** After the action succeeded. Premium uses are counted too, so Profile can
    show what was used and the numbers are there when limits move server-side. */
export const countAI = (kind: AllowanceKind): void => {
  const uid = signedInUid();
  if (uid) usePremiumStore.getState().record(uid, kind);
};
