/* Whether real payment is switched on. Off (the default) keeps the test
   switch in Profile exactly as before, so nothing changes for anyone until the
   Worker's billing endpoints and the Paddle account exist. On: Premium comes
   only from a subscription the Worker confirms.

   Read straight from import.meta.env rather than through lib/env, which throws
   on missing Firebase keys — premiumStore and its tests import this. */
export const billingEnabled = (): boolean => import.meta.env.VITE_BILLING_ENABLED === 'true';
