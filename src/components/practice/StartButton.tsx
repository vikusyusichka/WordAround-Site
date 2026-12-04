/* Setup start button — ports iOS SpeakingSetupStartButton: full-width (capped
   to the setup column), height 52 / 58@lg, radius 18 / 22, bold 16 / 18 label with a leading
   icon, a solid accent fill (no gradient) and an accent-30% drop shadow. */
import type { CSSProperties } from 'react';

import { Icon } from '@/components/primitives/Icon';
import { AllowanceHint } from '@/components/premium/AllowanceHint';
import type { AllowanceKind } from '@/lib/premium/allowance';

interface StartButtonProps {
  label: string;
  icon: string;
  accent?: string;
  /** Kept for callers; the button is a flat accent fill now. */
  accentDark?: string;
  disabled?: boolean;
  /** The free allowance this start spends; shows what is left under the
      button on the free plan. */
  allowance?: AllowanceKind;
  onClick: () => void;
}

const withAlpha = (color: string, pct: number) =>
  `color-mix(in srgb, ${color} ${pct}%, transparent)`;

export const StartButton = ({
  label,
  icon,
  accent,
  disabled,
  allowance,
  onClick,
}: StartButtonProps) => {
  const a = accent ?? 'var(--color-primary-blue)';

  const style: CSSProperties = {
    background: a,
    boxShadow: `0 8px 16px ${withAlpha(a, 30)}`,
  };

  const button = (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-[52px] w-full max-w-(--size-setup-max) items-center justify-center gap-2 rounded-[16px] text-[16px] font-bold text-white transition-transform hover:brightness-105 active:scale-[0.99] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
      style={style}
    >
      <Icon name={icon} className="size-[15px]" />
      <span>{label}</span>
    </button>
  );

  if (!allowance) return button;
  return (
    <div className="flex w-full max-w-(--size-setup-max) flex-col gap-2.5">
      {button}
      <AllowanceHint kind={allowance} />
    </div>
  );
};
