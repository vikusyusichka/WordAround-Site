import { describe, expect, it } from 'vitest';

import {
  PLAN_PRICE_CENTS,
  formatPrice,
  isBillingPlan,
  yearlyPerMonthCents,
  yearlySavingPercent,
} from '@/lib/premium/plans';

describe('plans', () => {
  it('makes monthly cost more per month than yearly', () => {
    expect(PLAN_PRICE_CENTS.monthly).toBeGreaterThan(yearlyPerMonthCents());
  });

  it('works out yearly as 4 € a month, a third off', () => {
    expect(yearlyPerMonthCents()).toBe(400);
    expect(yearlySavingPercent()).toBe(33);
  });

  it('writes prices the reader’s way', () => {
    expect(formatPrice(599, 'en')).toBe('€5.99');
    expect(formatPrice(4799, 'de')).toMatch(/^47,99\s€$/);
    expect(formatPrice(4799, 'uk')).toMatch(/^47,99\s€$/);
  });

  it('knows its two plans', () => {
    expect(isBillingPlan('monthly')).toBe(true);
    expect(isBillingPlan('yearly')).toBe(true);
    expect(isBillingPlan('weekly')).toBe(false);
  });
});
