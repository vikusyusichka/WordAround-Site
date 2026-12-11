import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/env', () => ({ env: { aiWorkerUrl: 'https://worker.test' } }));
vi.mock('firebase/auth', () => ({ getAuth: () => ({ currentUser: null }) }));

const { FREE_STATUS, BillingError, fetchBillingStatus, parseBillingStatus } = await import(
  '@/lib/billing'
);

describe('parseBillingStatus', () => {
  it('reads a subscription in its free month', () => {
    expect(
      parseBillingStatus({
        premium: true,
        status: 'trialing',
        plan: 'yearly',
        trialEndsAt: 1_800_000_000_000,
        renewsAt: 1_800_000_000_000,
        cancelAtPeriodEnd: false,
        trialAvailable: false,
      }),
    ).toEqual({
      premium: true,
      status: 'trialing',
      plan: 'yearly',
      trialEndsAt: 1_800_000_000_000,
      renewsAt: 1_800_000_000_000,
      cancelAtPeriodEnd: false,
      trialAvailable: false,
    });
  });

  it('treats anything odd as no subscription', () => {
    expect(parseBillingStatus(null)).toEqual(FREE_STATUS);
    expect(parseBillingStatus('yes')).toEqual(FREE_STATUS);
    expect(
      parseBillingStatus({ premium: 'true', status: 'gold', plan: 'weekly', renewsAt: -5 }),
    ).toEqual(FREE_STATUS);
  });

  it('only a literal true is Premium', () => {
    expect(parseBillingStatus({ premium: 1, status: 'active' }).premium).toBe(false);
  });

  it('assumes the free month is still there unless told otherwise', () => {
    expect(parseBillingStatus({}).trialAvailable).toBe(true);
    expect(parseBillingStatus({ trialAvailable: false }).trialAvailable).toBe(false);
  });
});

describe('fetchBillingStatus', () => {
  it('needs a signed-in account', async () => {
    await expect(fetchBillingStatus()).rejects.toBeInstanceOf(BillingError);
  });
});
