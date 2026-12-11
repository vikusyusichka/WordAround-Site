import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { signalServerLimit } from '@/lib/premium/limitSignal';

/* Only the signed-in uid is read from the session store. */
const session = vi.hoisted(() => ({
  state: { kind: 'authenticated', user: { uid: 'learner' } } as {
    kind: string;
    user?: { uid: string };
  },
}));
vi.mock('@/stores/sessionStore', () => ({
  useSessionStore: { getState: () => ({ state: session.state }) },
}));

const {
  PREMIUM_ACCOUNTS_KEY,
  PREMIUM_USAGE_KEY,
  allowAI,
  allowTranscription,
  countAI,
  hasAIAllowance,
  usePremiumStore,
} = await import('@/stores/premiumStore');

const useUp = (kind: Parameters<typeof countAI>[0], times: number) => {
  for (let i = 0; i < times; i++) countAI(kind);
};

beforeEach(() => {
  localStorage.clear();
  session.state = { kind: 'authenticated', user: { uid: 'learner' } };
  usePremiumStore.setState({ premiumAccounts: [], billing: {}, usage: {}, prompt: null });
});

describe('free plan', () => {
  it('allows AI actions until the daily five are used', () => {
    useUp('ai', 4);
    expect(allowAI('ai')).toBe(true);
    countAI('ai');
    expect(allowAI('ai')).toBe(false);
  });

  it('opens the Premium prompt when the limit is reached, and only then', () => {
    useUp('ai', 4);
    allowAI('ai');
    expect(usePremiumStore.getState().prompt).toBeNull();
    countAI('ai');
    allowAI('ai');
    expect(usePremiumStore.getState().prompt).toEqual({ kind: 'ai', reason: 'used-up' });
  });

  it('checks quietly without opening the prompt', () => {
    countAI('story');
    expect(hasAIAllowance('story')).toBe(false);
    expect(usePremiumStore.getState().prompt).toBeNull();
  });

  it('counts each account on its own', () => {
    countAI('conversation');
    expect(allowAI('conversation')).toBe(false);
    session.state = { kind: 'authenticated', user: { uid: 'someone-else' } };
    expect(allowAI('conversation')).toBe(true);
  });

  it('keeps the counts after a reload', () => {
    countAI('story');
    const stored = JSON.parse(localStorage.getItem(PREMIUM_USAGE_KEY) ?? '{}');
    expect(stored.learner).toHaveLength(1);
    expect(stored.learner[0].kind).toBe('story');
  });

  it('starts over after a reset', () => {
    useUp('ai', 5);
    usePremiumStore.getState().resetUsage('learner');
    expect(allowAI('ai')).toBe(true);
  });
});

describe('transcription', () => {
  it('turns down files over three minutes on the free plan', () => {
    expect(allowTranscription(181)).toBe(false);
    expect(usePremiumStore.getState().prompt).toEqual({
      kind: 'transcription',
      reason: 'too-long',
    });
  });

  it('allows one short file a week', () => {
    expect(allowTranscription(180)).toBe(true);
    countAI('transcription');
    expect(allowTranscription(60)).toBe(false);
    expect(usePremiumStore.getState().prompt).toEqual({ kind: 'transcription', reason: 'used-up' });
  });
});

describe('Premium (test switch)', () => {
  it('lifts every limit', () => {
    usePremiumStore.getState().setPremium('learner', true);
    useUp('ai', 20);
    useUp('conversation', 3);
    expect(allowAI('ai')).toBe(true);
    expect(allowAI('conversation')).toBe(true);
    expect(allowTranscription(3600)).toBe(true);
    expect(usePremiumStore.getState().prompt).toBeNull();
  });

  it('is stored per account and survives a reload', () => {
    usePremiumStore.getState().setPremium('learner', true);
    expect(JSON.parse(localStorage.getItem(PREMIUM_ACCOUNTS_KEY) ?? '[]')).toEqual(['learner']);
    session.state = { kind: 'authenticated', user: { uid: 'someone-else' } };
    countAI('story');
    expect(allowAI('story')).toBe(false);
  });

  it('closes an open limit prompt when switched on', () => {
    useUp('ai', 5);
    allowAI('ai');
    usePremiumStore.getState().setPremium('learner', true);
    expect(usePremiumStore.getState().prompt).toBeNull();
  });

  it('brings the limits back when switched off, uses made meanwhile included', () => {
    usePremiumStore.getState().setPremium('learner', true);
    useUp('ai', 6);
    usePremiumStore.getState().setPremium('learner', false);
    expect(allowAI('ai')).toBe(false);
  });
});

describe('deleted account', () => {
  it('leaves nothing of the account behind, and nothing of others is touched', () => {
    usePremiumStore.getState().setPremium('learner', true);
    countAI('ai');
    usePremiumStore.getState().setPremium('someone-else', true);
    usePremiumStore.getState().record('someone-else', 'story');

    usePremiumStore.getState().forgetAccount('learner');

    const { premiumAccounts, usage } = usePremiumStore.getState();
    expect(premiumAccounts).toEqual(['someone-else']);
    expect(usage.learner).toBeUndefined();
    expect(usage['someone-else']).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(PREMIUM_ACCOUNTS_KEY) ?? '[]')).toEqual([
      'someone-else',
    ]);
    expect(JSON.parse(localStorage.getItem(PREMIUM_USAGE_KEY) ?? '{}').learner).toBeUndefined();
  });
});

describe('Premium from a subscription (payment on)', () => {
  const subscribed = {
    premium: true,
    status: 'active' as const,
    plan: 'monthly' as const,
    trialEndsAt: null,
    renewsAt: Date.now() + 86_400_000,
    cancelAtPeriodEnd: false,
    trialAvailable: false,
  };

  beforeEach(() => {
    vi.stubEnv('VITE_BILLING_ENABLED', 'true');
    usePremiumStore.setState({ billing: {} });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('ignores the test switch', () => {
    usePremiumStore.getState().setPremium('learner', true);
    useUp('ai', 5);
    expect(allowAI('ai')).toBe(false);
  });

  it('lifts the limits for a subscriber the Worker confirmed', () => {
    usePremiumStore.getState().setBilling('learner', subscribed);
    useUp('ai', 20);
    expect(allowAI('ai')).toBe(true);
    expect(allowTranscription(3600)).toBe(true);
  });

  it('closes an open free-plan prompt once the subscription starts', () => {
    useUp('ai', 5);
    allowAI('ai');
    usePremiumStore.getState().setBilling('learner', subscribed);
    expect(usePremiumStore.getState().prompt).toBeNull();
  });

  it('brings the limits back when the subscription ends', () => {
    usePremiumStore.getState().setBilling('learner', subscribed);
    useUp('ai', 5);
    usePremiumStore.getState().setBilling('learner', { ...subscribed, premium: false, status: 'canceled' });
    expect(allowAI('ai')).toBe(false);
  });

  it('forgets the status of a deleted account', () => {
    usePremiumStore.getState().setBilling('learner', subscribed);
    usePremiumStore.getState().forgetAccount('learner');
    expect(usePremiumStore.getState().billing.learner).toBeUndefined();
  });
});

describe('the Worker turning a request down', () => {
  it('opens the free-plan prompt for a free account', () => {
    signalServerLimit('story');
    expect(usePremiumStore.getState().prompt).toEqual({ kind: 'story', reason: 'used-up' });
  });

  it('opens the fair-use prompt for a Premium account', () => {
    usePremiumStore.getState().setPremium('learner', true);
    signalServerLimit('ai');
    expect(usePremiumStore.getState().prompt).toEqual({ kind: 'ai', reason: 'fair-use' });
  });

  it('reads an unknown kind as the shared AI pool', () => {
    signalServerLimit('something-new');
    expect(usePremiumStore.getState().prompt?.kind).toBe('ai');
  });
});

describe('signed out', () => {
  it('blocks nothing and records nothing', () => {
    session.state = { kind: 'unauthenticated' };
    countAI('ai');
    expect(usePremiumStore.getState().usage).toEqual({});
    expect(allowAI('ai')).toBe(true);
  });
});
