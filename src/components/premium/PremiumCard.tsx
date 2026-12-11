/* Premium in Profile.

   Payment on: where the subscription stands, and one button — "Try a month
   free" (to the plans page) or "Manage subscription" (Paddle's page).
   TEST MODE (payment off): the button switches Premium on and off with no
   payment, so the free plan and Premium can both be tried out.

   Shows what Premium adds and what the free plan has used today (this week
   for transcriptions).

   Read top to bottom: the plan, how much of today's AI is left, the button.
   What Premium adds and the four counters come after, folded away on a
   phone — the button used to sit ~900 px down the profile there (QA). */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { PREMIUM_ACCENT, PREMIUM_ACCENT_TEXT } from '@/components/premium/PremiumLimitDialog';
import { subscriptionLine } from '@/components/premium/subscriptionText';
import { FoldOnPhone } from '@/components/practice/FoldOnPhone';
import { usePremium } from '@/hooks/usePremium';
import { openManageSubscription } from '@/lib/billing';
import { ALLOWANCE_KINDS, FREE_ALLOWANCE, usedCount } from '@/lib/premium/allowance';

const PERKS = [
  { key: 'ai', icon: 'wand.and.stars' },
  { key: 'conversation', icon: 'bubble.left.and.bubble.right.fill' },
  { key: 'transcription', icon: 'waveform.badge.plus' },
] as const;

export const PremiumCard = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { isPremium, usage, billing, billingOn, setPremium, resetUsage } = usePremium();
  const hash = useRouterState({ select: (s) => s.location.hash });
  const cardRef = useRef<HTMLElement>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inTrial = billingOn && billing?.status === 'trialing';
  const stateLine = billingOn && billing ? subscriptionLine(billing, t, i18n.resolvedLanguage) : null;

  const onMainButton = async () => {
    if (!billingOn) {
      setPremium(!isPremium);
      return;
    }
    if (!isPremium) {
      void navigate({ to: '/profile/premium' });
      return;
    }
    setError(null);
    setOpening(true);
    try {
      await openManageSubscription();
    } catch {
      setError(t('billing.error.portal'));
      setOpening(false);
    }
  };

  const mainLabel = !billingOn
    ? isPremium
      ? t('premium.button.off')
      : t('premium.button.on')
    : isPremium
      ? t('billing.button.manage')
      : billing?.trialAvailable === false
        ? t('billing.button.get')
        : t('billing.button.tryFree');

  /* Arriving from the "limit reached" prompt (/profile#premium). */
  useEffect(() => {
    if (hash === 'premium') cardRef.current?.scrollIntoView({ block: 'start' });
  }, [hash]);

  const now = Date.now();
  const aiUsed = usedCount(usage, 'ai', now);
  const aiLimit = FREE_ALLOWANCE.ai.limit;

  return (
    <section ref={cardRef} id="premium" aria-labelledby="premium-title" className="scroll-mt-6">
      <SurfaceCard accent={PREMIUM_ACCENT} blobOpacity={0.14}>
        <div className="flex flex-col gap-5 p-[18px] sm:p-6">
          {/* Header */}
          <div className="flex items-center gap-3.5">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-full"
              style={{ background: `color-mix(in srgb, ${PREMIUM_ACCENT} 16%, transparent)` }}
            >
              <Icon name="crown.fill" className="size-5" style={{ color: PREMIUM_ACCENT }} />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2
                id="premium-title"
                className="text-[18px] leading-tight font-black text-(--color-primary-blue-dark)"
              >
                {t('premium.title')}
              </h2>
              <span
                className="w-fit rounded-full px-2.5 py-0.5 text-[12px] font-bold"
                style={
                  isPremium
                    ? { background: PREMIUM_ACCENT, color: '#fff' }
                    : {
                        background:
                          'color-mix(in srgb, var(--color-primary-blue) 12%, transparent)',
                        color: 'var(--color-primary-blue)',
                      }
                }
              >
                {inTrial
                  ? t('billing.status.trial')
                  : isPremium
                    ? t('premium.status.premium')
                    : t('premium.status.free')}
              </span>
            </div>
          </div>

          <p className="text-[14px] leading-[1.45] font-medium text-(--color-text-secondary)">
            {isPremium ? t('premium.body.premium') : t('premium.body.free')}
          </p>

          {stateLine && (
            <p className="-mt-2 text-[14px] leading-[1.45] font-semibold text-(--color-primary-blue-dark)">
              {stateLine}
            </p>
          )}

          {!isPremium && (
            <p className="-mt-2 text-[14px] font-semibold text-(--color-primary-blue-dark)">
              {t('premium.usage.ai')}:{' '}
              <span className={`font-bold tabular-nums ${aiUsed >= aiLimit ? 'text-(--color-profile-danger)' : ''}`}>
                {t('premium.usage.count', { used: Math.min(aiUsed, aiLimit), limit: aiLimit })}
              </span>
            </p>
          )}

          {/* The one button */}
          <button
            type="button"
            onClick={() => void onMainButton()}
            disabled={opening}
            aria-pressed={billingOn ? undefined : isPremium}
            className={`flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-bold transition-transform hover:brightness-105 active:scale-[0.99] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none ${
              isPremium
                ? 'border border-(--color-auth-field-border) bg-(--color-surface) text-(--color-text-secondary)'
                : 'text-white shadow-[0_8px_16px_rgba(245,158,11,0.28)]'
            }`}
            style={isPremium ? undefined : { background: PREMIUM_ACCENT }}
          >
            <Icon name="crown.fill" className="size-4" />
            {mainLabel}
          </button>
          {error && (
            <p role="alert" className="-mt-2 text-[13px] font-semibold text-(--color-profile-danger)">
              {error}
            </p>
          )}

          <FoldOnPhone label={t('premium.details')} gapClassName="gap-5">
            {/* What Premium adds */}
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
                    {t(`premium.perk.${perk.key}`)}
                  </span>
                </li>
              ))}
            </ul>

            {/* Used today / this week */}
            <div className="flex flex-col gap-1">
              <span className="text-[12px] font-bold tracking-[0.06em] text-(--color-text-secondary) uppercase">
                {t('premium.usage.title')}
              </span>
              <dl className="flex flex-col">
                {ALLOWANCE_KINDS.map((kind) => {
                  const used = usedCount(usage, kind, now);
                  const { limit } = FREE_ALLOWANCE[kind];
                  const isUsedUp = !isPremium && used >= limit;
                  return (
                    <div
                      key={kind}
                      className="flex items-center justify-between gap-3 border-b border-(--color-surface-border) py-2 last:border-b-0"
                    >
                      <dt className="text-[14px] font-semibold text-(--color-primary-blue-dark)">
                        {t(`premium.usage.${kind}`)}
                      </dt>
                      <dd
                        className={`shrink-0 text-[14px] font-bold tabular-nums ${
                          isUsedUp ? 'text-(--color-profile-danger)' : 'text-(--color-text-secondary)'
                        }`}
                      >
                        {isPremium
                          ? t('premium.usage.unlimited', { used })
                          : t('premium.usage.count', { used: Math.min(used, limit), limit })}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </FoldOnPhone>

          {billingOn ? (
            isPremium && (
              <Link
                to="/profile/premium"
                className="w-fit text-[13px] font-bold text-(--color-primary-blue) underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
              >
                {t('billing.seePlans')}
              </Link>
            )
          ) : (
          <div className="flex flex-col gap-1.5">
            <p className="text-[12px] leading-[1.45] font-medium text-(--color-text-secondary)">
              {t('premium.testNote')}
            </p>
            <button
              type="button"
              onClick={resetUsage}
              className="w-fit text-[13px] font-bold text-(--color-primary-blue) underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
            >
              {t('premium.reset')}
            </button>
          </div>
          )}
        </div>
      </SurfaceCard>
    </section>
  );
};
