/* The Premium page: pick yearly or monthly, start the free month (or
   subscribe, if the account has had it), and see what Premium adds. For a
   subscriber it shows where the subscription stands and the way to Paddle's
   page to manage it.

   Yearly is chosen to begin with and carries the saving: it is the better
   deal for the learner and the steadier one for the site. The fine print
   under the button says, before anyone pays, what is charged and when — the
   date the free month ends, the price after it, how to stop it. */
import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { PREMIUM_ACCENT, PREMIUM_ACCENT_TEXT } from '@/components/premium/PremiumLimitDialog';
import { subscriptionLine } from '@/components/premium/subscriptionText';
import { usePremium } from '@/hooks/usePremium';
import { useRefreshBilling } from '@/hooks/useBillingSync';
import { BillingError, openManageSubscription, startCheckout } from '@/lib/billing';
import { addLocalDays } from '@/lib/localDay';
import {
  BILLING_PLANS,
  PLAN_PRICE_CENTS,
  TRIAL_DAYS,
  formatPrice,
  yearlyPerMonthCents,
  yearlySavingPercent,
  type BillingPlan,
} from '@/lib/premium/plans';
import { PRIVACY_URL, TERMS_URL } from '@/lib/profileLinks';

const PERKS = [
  { key: 'ai', icon: 'wand.and.stars' },
  { key: 'conversation', icon: 'bubble.left.and.bubble.right.fill' },
  { key: 'transcription', icon: 'waveform.badge.plus' },
  { key: 'pronunciation', icon: 'mic.fill' },
  { key: 'models', icon: 'crown.fill' },
] as const;

/** How long to wait for Paddle's webhook to reach the Worker after paying. */
const ACTIVATION_TRIES = 15;
const ACTIVATION_GAP_MS = 2000;

type Phase = 'idle' | 'opening' | 'activating' | 'activated' | 'slow';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const PremiumPlans = () => {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  const { isPremium, billing, billingOn } = usePremium();
  const refreshBilling = useRefreshBilling();
  const [plan, setPlan] = useState<BillingPlan>('yearly');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);

  const trial = billing?.trialAvailable !== false;
  const price = formatPrice(PLAN_PRICE_CENTS[plan], lang);
  const per = t(`billing.per.${plan}`);
  const firstChargeDay = new Intl.DateTimeFormat(lang, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(addLocalDays(Date.now(), TRIAL_DAYS));

  const activate = async () => {
    setPhase('activating');
    for (let i = 0; i < ACTIVATION_TRIES; i++) {
      try {
        if (await refreshBilling()) {
          setPhase('activated');
          return;
        }
      } catch {
        /* keep trying until the time is up */
      }
      await wait(ACTIVATION_GAP_MS);
    }
    setPhase('slow');
  };

  const onSubscribe = async () => {
    setError(null);
    setPhase('opening');
    try {
      const outcome = await startCheckout(plan, { locale: lang });
      if (outcome === 'completed') await activate();
      else setPhase('idle');
    } catch (e) {
      setPhase('idle');
      setError(
        e instanceof BillingError && e.code === 'checkout-unavailable'
          ? t('billing.error.unavailable')
          : t('billing.error.checkout'),
      );
    }
  };

  const onManage = async () => {
    setError(null);
    setPhase('opening');
    try {
      await openManageSubscription();
    } catch {
      setPhase('idle');
      setError(t('billing.error.portal'));
    }
  };

  const busy = phase === 'opening' || phase === 'activating';

  return (
    <div className="flex flex-col gap-5">
      {!billingOn && (
        <p className="rounded-2xl bg-(--color-goal-bg) px-5 py-4 text-[14px] font-semibold text-(--color-text-secondary)">
          {t('billing.notOnYet')}
        </p>
      )}

      {phase === 'activated' || phase === 'slow' ? (
        <SurfaceCard accent={PREMIUM_ACCENT} blobOpacity={0.14}>
          <div role="status" className="flex items-start gap-3.5 p-[18px] sm:p-6">
            <Icon
              name={phase === 'activated' ? 'checkmark.circle.fill' : 'info.circle.fill'}
              className="mt-0.5 size-6 shrink-0"
              style={{ color: PREMIUM_ACCENT }}
            />
            <div className="flex flex-col gap-1">
              <p className="text-[17px] font-black text-(--color-primary-blue-dark)">
                {phase === 'activated' ? t('billing.done.title') : t('billing.slow.title')}
              </p>
              <p className="text-[14px] leading-[1.45] font-medium text-(--color-text-secondary)">
                {phase === 'activated' ? t('billing.done.body') : t('billing.slow.body')}
              </p>
            </div>
          </div>
        </SurfaceCard>
      ) : isPremium ? (
        /* Subscriber: where it stands, and the way to change it. */
        <SurfaceCard accent={PREMIUM_ACCENT} blobOpacity={0.14}>
          <div className="flex flex-col gap-4 p-[18px] sm:p-6">
            <div className="flex items-center gap-3">
              <Icon name="crown.fill" className="size-5" style={{ color: PREMIUM_ACCENT }} />
              <p className="text-[17px] font-black text-(--color-primary-blue-dark)">
                {billing?.status === 'trialing' ? t('billing.status.trial') : t('premium.status.premium')}
                {billing?.plan ? ` · ${t(`billing.plan.${billing.plan}.name`)}` : ''}
              </p>
            </div>
            {billing && (
              <p className="text-[14px] leading-[1.45] font-semibold text-(--color-text-secondary)">
                {subscriptionLine(billing, t, lang)}
              </p>
            )}
            <button
              type="button"
              onClick={() => void onManage()}
              disabled={busy}
              className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) text-[16px] font-bold text-(--color-primary-blue-dark) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
            >
              {t('billing.button.manage')}
            </button>
            <p className="text-[12px] leading-[1.45] font-medium text-(--color-text-secondary)">
              {t('billing.manageNote')}
            </p>
          </div>
        </SurfaceCard>
      ) : (
        /* Not subscribed: the two plans. */
        <SurfaceCard accent={PREMIUM_ACCENT} blobOpacity={0.14}>
          <div className="flex flex-col gap-4 p-[18px] sm:p-6">
            {trial && (
              <p
                className="w-fit rounded-full px-3 py-1 text-[13px] font-black"
                style={{ background: PREMIUM_ACCENT, color: '#fff' }}
              >
                {t('billing.trialBadge', { days: TRIAL_DAYS })}
              </p>
            )}

            <div role="radiogroup" aria-label={t('billing.choosePlan')} className="grid gap-3 sm:grid-cols-2">
              {BILLING_PLANS.map((id) => {
                const selected = plan === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPlan(id)}
                    className={`relative flex flex-col items-start gap-1 rounded-2xl border-2 bg-(--color-surface) px-4 py-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none ${
                      selected
                        ? 'border-(--color-accent-amber)'
                        : 'border-(--color-auth-field-border) hover:border-(--color-accent-amber)/50'
                    }`}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="text-[15px] font-bold text-(--color-primary-blue-dark)">
                        {t(`billing.plan.${id}.name`)}
                      </span>
                      {id === 'yearly' && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[11px] font-black whitespace-nowrap"
                          style={{
                            background: `color-mix(in srgb, ${PREMIUM_ACCENT} 18%, transparent)`,
                            color: PREMIUM_ACCENT_TEXT,
                          }}
                        >
                          {t('billing.save', { percent: yearlySavingPercent() })}
                        </span>
                      )}
                    </span>
                    <span className="text-[24px] leading-tight font-black text-(--color-primary-blue-dark) tabular-nums">
                      {id === 'yearly'
                        ? formatPrice(yearlyPerMonthCents(), lang)
                        : formatPrice(PLAN_PRICE_CENTS.monthly, lang)}
                      <span className="text-[14px] font-bold whitespace-nowrap text-(--color-text-secondary)">
                        {' '}
                        {t('billing.per.monthly')}
                      </span>
                    </span>
                    <span className="text-[13px] font-semibold text-(--color-text-secondary)">
                      {id === 'yearly'
                        ? t('billing.plan.yearly.billed', { price: formatPrice(PLAN_PRICE_CENTS.yearly, lang) })
                        : t('billing.plan.monthly.billed')}
                    </span>
                    {selected && (
                      <Icon
                        name="checkmark.circle.fill"
                        aria-hidden
                        className="absolute right-3 bottom-3 size-5"
                        style={{ color: PREMIUM_ACCENT }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void onSubscribe()}
              disabled={busy || !billingOn}
              className="flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-bold text-white shadow-[0_8px_16px_rgba(245,158,11,0.28)] transition-transform hover:brightness-105 active:scale-[0.99] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
              style={{ background: PREMIUM_ACCENT }}
            >
              <Icon name="crown.fill" className="size-4" />
              {phase === 'activating'
                ? t('billing.activating')
                : phase === 'opening'
                  ? t('billing.opening')
                  : trial
                    ? t('billing.button.startTrial')
                    : t('billing.button.subscribe', { price, per })}
            </button>

            <p className="text-[13px] leading-[1.5] font-medium text-(--color-text-secondary)">
              {trial
                ? t(`billing.fine.trial.${plan}`, {
                    date: firstChargeDay,
                    price,
                    zero: formatPrice(0, lang),
                  })
                : t(`billing.fine.paid.${plan}`, { price })}{' '}
              <span className="inline-flex items-center gap-1">
                <Icon name="lock.fill" aria-hidden className="size-3" />
                {t('billing.fine.secure')}
              </span>
            </p>
          </div>
        </SurfaceCard>
      )}

      {error && (
        <p role="alert" className="text-[14px] font-semibold text-(--color-profile-danger)">
          {error}
        </p>
      )}

      {/* What Premium adds */}
      <SurfaceCard>
        <div className="flex flex-col gap-3 p-[18px] sm:p-6">
          <h3 className="text-[16px] font-black text-(--color-primary-blue-dark)">
            {t('billing.whatYouGet')}
          </h3>
          <ul className="flex flex-col gap-2.5">
            {PERKS.map((perk) => (
              <li key={perk.key} className="flex items-start gap-2.5">
                <Icon
                  name={perk.icon}
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0"
                  style={{ color: PREMIUM_ACCENT_TEXT }}
                />
                <span className="text-[14px] leading-[1.4] font-semibold text-(--color-primary-blue-dark)">
                  {t(`billing.perk.${perk.key}`)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-[13px] leading-[1.45] font-medium text-(--color-text-secondary)">
            {t('billing.freeStays')}
          </p>
        </div>
      </SurfaceCard>

      {/* Questions people ask before paying */}
      <SurfaceCard>
        <dl className="flex flex-col gap-4 p-[18px] sm:p-6">
          {(['when', 'cancel', 'refund', 'classes'] as const).map((q) => (
            <div key={q} className="flex flex-col gap-1">
              <dt className="text-[15px] font-bold text-(--color-primary-blue-dark)">
                {t(`billing.faq.${q}.q`)}
              </dt>
              <dd className="text-[14px] leading-[1.5] font-medium text-(--color-text-secondary)">
                {t(`billing.faq.${q}.a`, { days: TRIAL_DAYS })}
              </dd>
            </div>
          ))}
        </dl>
      </SurfaceCard>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-bold text-(--color-primary-blue)">
        <Link to="/legal/subscription" className="underline-offset-2 hover:underline">
          {t('legal.subscription.short')}
        </Link>
        <a href={TERMS_URL} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
          {t('profile.row.terms')}
        </a>
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
          {t('profile.row.privacy')}
        </a>
      </p>
    </div>
  );
};
