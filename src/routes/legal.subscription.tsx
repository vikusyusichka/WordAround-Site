/* /legal/subscription — the terms of Premium: who sells it (Paddle, as
   merchant of record), the prices, the free month, renewal, cancelling and
   refunds. Public, so Paddle's review and anyone deciding whether to pay can
   read it without an account.

   The general Terms and Privacy pages live on wordaround.app; this page only
   covers what paying adds. A draft for the owner to check — not legal advice. */
import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { PageHeader } from '@/components/shell/PageHeader';
import { PublicFrame } from '@/components/shell/PublicFrame';
import { PLAN_PRICE_CENTS, TRIAL_DAYS, formatPrice } from '@/lib/premium/plans';
import { TERMS_URL } from '@/lib/profileLinks';
import { waitForAuthReady } from '@/stores/sessionStore';

export const Route = createFileRoute('/legal/subscription')({
  beforeLoad: () => waitForAuthReady(),
  component: SubscriptionTermsRoute,
});

const SECTIONS = ['seller', 'prices', 'trial', 'renewal', 'cancel', 'refunds', 'fairUse', 'free', 'contact'] as const;

/** Change when the text changes. */
const UPDATED = Date.UTC(2026, 11, 11);

function SubscriptionTermsRoute() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  const values = {
    monthly: formatPrice(PLAN_PRICE_CENTS.monthly, lang),
    yearly: formatPrice(PLAN_PRICE_CENTS.yearly, lang),
    days: TRIAL_DAYS,
    terms: TERMS_URL,
  };

  return (
    <PublicFrame>
      <ContentContainer>
        <PageHeader title={t('legal.subscription.title')} subtitle={t('legal.subscription.subtitle')} />
        <SurfaceCard as="article">
          <div className="flex max-w-[760px] flex-col gap-5 p-[18px] sm:p-7">
            <p className="text-[13px] font-bold text-(--color-text-secondary)">
              {t('legal.updated', {
                date: new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(
                  UPDATED,
                ),
              })}
            </p>
            {SECTIONS.map((id) => (
              <section key={id} className="flex flex-col gap-1.5">
                <h2 className="text-[17px] font-black text-(--color-primary-blue-dark)">
                  {t(`legal.subscription.${id}.title`)}
                </h2>
                <p className="text-[15px] leading-[1.6] font-medium text-(--color-text-secondary)">
                  {t(`legal.subscription.${id}.body`, values)}
                </p>
              </section>
            ))}
          </div>
        </SurfaceCard>
      </ContentContainer>
    </PublicFrame>
  );
}
