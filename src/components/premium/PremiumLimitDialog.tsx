/* The "free allowance used up" prompt. One for the whole signed-in app,
   mounted in AppShell and opened by allowAI() / allowTranscription() from
   wherever the AI action was started, so no screen carries its own copy.

   It appears only at the moment a limit is hit — never as a banner in
   advance. "See Premium" goes to the Premium page with the plans when payment
   is on, and to the Premium card in Profile in test mode. */
import { useEffect, useRef } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { renewalText } from '@/components/premium/renewal';
import { usePremium } from '@/hooks/usePremium';
import { billingEnabled } from '@/lib/premium/billingFlag';
import { usePremiumStore, type LimitPrompt } from '@/stores/premiumStore';

export const PREMIUM_ACCENT = 'var(--color-accent-amber)';
export const PREMIUM_ACCENT_TEXT = 'var(--color-accent-amber-text)';

export const PremiumLimitDialog = () => {
  const prompt = usePremiumStore((s) => s.prompt);
  return prompt ? <LimitDialog prompt={prompt} /> : null;
};

const LimitDialog = ({ prompt }: { prompt: LimitPrompt }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { usage } = usePremium();
  const laterRef = useRef<HTMLButtonElement>(null);

  const close = () => usePremiumStore.getState().dismissPrompt();
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true);
  useEscapeKey(true, close, 'document');
  useEffect(() => {
    laterRef.current?.focus();
  }, []);

  const tooLong = prompt.reason === 'too-long';
  /* A subscriber over the hidden cap: nothing to sell, just say when. */
  const fairUse = prompt.reason === 'fair-use';
  const titleKey = tooLong ? 'tooLong' : fairUse ? 'fairUse' : prompt.kind;

  const renewLine =
    tooLong || fairUse
      ? null
      : renewalText(usage, prompt.kind, Date.now(), i18n.resolvedLanguage, t, 'limit');

  const seePremium = () => {
    close();
    if (billingEnabled()) void navigate({ to: '/profile/premium' });
    else void navigate({ to: '/profile', hash: 'premium' });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      style={{ background: 'rgba(20, 24, 40, 0.28)' }}
      onClick={close}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="premium-limit-title"
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[440px] flex-col gap-4 rounded-[26px] bg-(--color-surface) p-6 shadow-[0_24px_60px_rgba(20,24,40,0.18)]"
      >
        <span
          aria-hidden
          className="grid size-12 place-items-center rounded-full"
          style={{ background: `color-mix(in srgb, ${PREMIUM_ACCENT} 16%, transparent)` }}
        >
          <Icon name="crown.fill" className="size-[22px]" style={{ color: PREMIUM_ACCENT }} />
        </span>

        <h2
          id="premium-limit-title"
          className="text-[19px] leading-[1.3] font-bold text-(--color-primary-blue-dark)"
        >
          {t(`premium.limit.title.${titleKey}`)}
        </h2>

        <div className="flex flex-col gap-2 text-[15px] leading-[1.45] font-medium text-(--color-text-secondary)">
          <p>{t(`premium.limit.body.${titleKey}`)}</p>
          {renewLine && <p>{renewLine}</p>}
          {!fairUse && (
            <p className="font-bold" style={{ color: PREMIUM_ACCENT_TEXT }}>
              {billingEnabled() ? t('premium.limit.premiumLineTrial') : t('premium.limit.premiumLine')}
            </p>
          )}
        </div>

        <div className="mt-1 flex flex-wrap justify-end gap-3">
          <button
            ref={laterRef}
            type="button"
            onClick={close}
            className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {fairUse ? t('premium.limit.ok') : t('premium.limit.later')}
          </button>
          {!fairUse && (
            <button
              type="button"
              onClick={seePremium}
              className="flex h-11 items-center gap-2 rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[15px] font-semibold text-white shadow-[0_5px_10px_rgba(43,92,250,0.20)] transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <Icon name="crown.fill" className="size-[14px]" />
              {t('premium.limit.seePremium')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
