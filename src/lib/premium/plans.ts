/* The two Premium plans and the free month. The prices people pay are set in
   Paddle (four prices: each plan with and without the trial); these are the
   same numbers for the site to show before the checkout opens. Change both
   together.

   Monthly costs more per month than yearly on purpose: yearly is the plan to
   push, it pays once a year (one card fee instead of twelve) and keeps people
   for longer. */

export type BillingPlan = 'monthly' | 'yearly';

export const BILLING_PLANS: BillingPlan[] = ['yearly', 'monthly'];

export const isBillingPlan = (value: unknown): value is BillingPlan =>
  value === 'monthly' || value === 'yearly';

/** Prices in euro cents, VAT included — what the buyer pays. */
export const PLAN_PRICE_CENTS: Record<BillingPlan, number> = {
  monthly: 599,
  yearly: 4799,
};

export const TRIAL_DAYS = 30;

export const CURRENCY = 'EUR';

/** What the yearly plan comes to per month, in cents, to the nearest cent
    (4799 / 12 = 399.9 → 400, shown as 4,00 €). */
export const yearlyPerMonthCents = (): number => Math.round(PLAN_PRICE_CENTS.yearly / 12);

/** How much less yearly costs than twelve months of monthly, in whole percent. */
export const yearlySavingPercent = (): number =>
  Math.round((1 - PLAN_PRICE_CENTS.yearly / (PLAN_PRICE_CENTS.monthly * 12)) * 100);

/** `narrowSymbol`: Ukrainian would otherwise write "47,99 EUR". */
export const formatPrice = (cents: number, lang: string | undefined): string =>
  new Intl.NumberFormat(lang, {
    style: 'currency',
    currency: CURRENCY,
    currencyDisplay: 'narrowSymbol',
  }).format(cents / 100);
