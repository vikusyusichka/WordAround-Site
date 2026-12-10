/* "Free AI actions left today: 3 of 5" — one quiet line under an AI button,
   on the free plan only. It says how much is left before the limit prompt
   would appear, so the prompt never comes as a surprise. Hidden for Premium,
   where there is nothing to count down. */
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { PREMIUM_ACCENT, PREMIUM_ACCENT_TEXT } from '@/components/premium/PremiumLimitDialog';
import { renewalText } from '@/components/premium/renewal';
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
  /** A second line: which buttons here spend the allowance. */
  note?: string;
  className?: string;
}

export const AllowanceHint = ({
  kind,
  textKey,
  align = 'center',
  note,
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
  const renews = left > 0 ? null : renewalText(usage, kind, now, i18n.resolvedLanguage, t, 'hint');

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
        {note && (
          <span className="mt-0.5 block font-medium text-(--color-text-secondary)">{note}</span>
        )}
      </span>
    </p>
  );
};
