/* "Free AI actions left today: 3 of 5" — one quiet line under an AI button,
   on the free plan only. It says how much is left before the limit prompt
   would appear, so the prompt never comes as a surprise. Hidden for Premium,
   where there is nothing to count down. */
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { PREMIUM_ACCENT, PREMIUM_ACCENT_TEXT } from '@/components/premium/PremiumLimitDialog';
import { renewalDate } from '@/components/premium/renewal';
import { usePremium } from '@/hooks/usePremium';
import {
  FREE_ALLOWANCE,
  FREE_STORY_CHAPTERS,
  FREE_TRANSCRIPTION_MAX_SECONDS,
  remainingCount,
  type AllowanceKind,
} from '@/lib/premium/allowance';

interface AllowanceHintProps {
  kind: AllowanceKind;
  /** The line to show instead of the usual one for `kind` — story chapters
      past the free ones say why they count. */
  textKey?: 'premium.hint.storyChapters';
  /** `start` under a button that sits at the start of its row. */
  align?: 'center' | 'start';
  className?: string;
}

export const AllowanceHint = ({
  kind,
  textKey,
  align = 'center',
  className = '',
}: AllowanceHintProps) => {
  const { t, i18n } = useTranslation();
  const { uid, isPremium, usage } = usePremium();
  if (!uid || isPremium) return null;

  const now = Date.now();
  const left = remainingCount(usage, kind, now);
  const text = t(textKey ?? `premium.hint.${kind}`, {
    left,
    limit: FREE_ALLOWANCE[kind].limit,
    minutes: FREE_TRANSCRIPTION_MAX_SECONDS / 60,
    chapters: FREE_STORY_CHAPTERS,
  });
  const renews = (() => {
    if (left > 0) return null;
    const date = renewalDate(usage, kind, now, i18n.resolvedLanguage);
    return date ? t('premium.hint.renewsOn', { date }) : t('premium.hint.renewsTomorrow');
  })();

  return (
    <p
      className={`flex items-start gap-1.5 text-[13px] leading-[1.4] font-semibold ${
        align === 'center' ? 'justify-center text-center' : 'justify-start text-left'
      } ${className}`}
      style={{ color: left > 0 ? 'var(--color-text-secondary)' : PREMIUM_ACCENT_TEXT }}
    >
      <Icon
        name="crown.fill"
        aria-hidden
        className="mt-[2px] size-3.5 shrink-0"
        style={{ color: PREMIUM_ACCENT }}
      />
      <span>
        {text}
        {renews && ` · ${renews}`}
      </span>
    </p>
  );
};
