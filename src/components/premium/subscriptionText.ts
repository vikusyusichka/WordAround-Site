/* One sentence on where a subscription stands, said the same way in the
   Profile card and on the Premium page:
     "Free month until 10 January, then 5,99 € a month."
     "Renews on 10 January: 47,99 € for the year."
     "Cancelled: Premium stays on until 10 January."
     "The last payment did not go through. Update your card to keep Premium." */
import type { TFunction } from 'i18next';

import type { BillingStatus } from '@/lib/billing';
import { PLAN_PRICE_CENTS, formatPrice } from '@/lib/premium/plans';

const formatDay = (millis: number, lang: string | undefined): string =>
  new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(millis);

export const subscriptionLine = (
  billing: BillingStatus,
  t: TFunction,
  lang: string | undefined,
): string | null => {
  if (billing.status === 'past_due') return t('billing.state.pastDue');
  const plan = billing.plan ?? 'monthly';
  const price = formatPrice(PLAN_PRICE_CENTS[plan], lang);
  const per = t(`billing.per.${plan}`);
  if (billing.cancelAtPeriodEnd && billing.renewsAt) {
    return t('billing.state.cancelled', { date: formatDay(billing.renewsAt, lang) });
  }
  if (billing.status === 'trialing' && billing.trialEndsAt) {
    return t('billing.state.trial', { date: formatDay(billing.trialEndsAt, lang), price, per });
  }
  if (billing.status === 'active' && billing.renewsAt) {
    return t('billing.state.renews', { date: formatDay(billing.renewsAt, lang), price, per });
  }
  return null;
};
