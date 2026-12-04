/* In place of an AI session opened when its free allowance is already used
   up — reloaded, opened again from history or from a saved link. The setup
   screen asks before it leaves, so a learner who comes the usual way never
   sees this; it closes the way round that check. Says the same as the limit
   prompt, with a way back and a way to Premium. */
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { PREMIUM_ACCENT, PREMIUM_ACCENT_TEXT } from '@/components/premium/PremiumLimitDialog';
import { renewalDate } from '@/components/premium/renewal';
import { usePremium } from '@/hooks/usePremium';
import type { AllowanceKind } from '@/lib/premium/allowance';

interface AllowanceLockedProps {
  kind: AllowanceKind;
  backLabel: string;
  onBack: () => void;
}

export const AllowanceLocked = ({ kind, backLabel, onBack }: AllowanceLockedProps) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { usage } = usePremium();
  const date = renewalDate(usage, kind, Date.now(), i18n.resolvedLanguage);

  return (
    <div
      role="status"
      className="mx-auto my-10 flex w-full max-w-[460px] flex-col items-center gap-4 rounded-[26px] bg-(--color-surface) p-6 text-center shadow-[0_12px_30px_rgba(20,24,40,0.08)]"
    >
      <span
        aria-hidden
        className="grid size-12 place-items-center rounded-full"
        style={{ background: `color-mix(in srgb, ${PREMIUM_ACCENT} 16%, transparent)` }}
      >
        <Icon name="crown.fill" className="size-[22px]" style={{ color: PREMIUM_ACCENT }} />
      </span>

      <h1 className="text-[19px] leading-[1.3] font-bold text-(--color-primary-blue-dark)">
        {t(`premium.limit.title.${kind}`)}
      </h1>

      <div className="flex flex-col gap-2 text-[15px] leading-[1.45] font-medium text-(--color-text-secondary)">
        <p>{t(`premium.limit.body.${kind}`)}</p>
        <p>{date ? t('premium.limit.renewsOn', { date }) : t('premium.limit.renewsTomorrow')}</p>
        <p className="font-bold" style={{ color: PREMIUM_ACCENT_TEXT }}>
          {t('premium.limit.premiumLine')}
        </p>
      </div>

      <div className="mt-1 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          {backLabel}
        </button>
        <button
          type="button"
          onClick={() => void navigate({ to: '/profile', hash: 'premium' })}
          className="flex h-11 items-center gap-2 rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[15px] font-semibold text-white shadow-[0_5px_10px_rgba(43,92,250,0.20)] transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Icon name="crown.fill" className="size-[14px]" />
          {t('premium.limit.seePremium')}
        </button>
      </div>
    </div>
  );
};
