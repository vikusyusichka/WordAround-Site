/* Building blocks shared by the full-screen sessions drawn in a set's colours
   (Memorize, Test): the centred panel, its two buttons, and the titled
   sections and switches of their settings. */
import type { ReactNode } from 'react';

import { tint } from '@/lib/colorMix';
import type { SetTheme } from '@/lib/setColors';

export const SessionPanel = ({
  theme,
  align = 'center',
  children,
}: {
  theme: SetTheme;
  /** 'start' for a form (settings) rather than a message. */
  align?: 'center' | 'start';
  children: ReactNode;
}) => (
  <div
    className={`mx-auto flex w-full max-w-[620px] flex-col gap-5 rounded-[30px] px-5 py-8 lg:px-8 ${
      align === 'center' ? 'items-center text-center' : 'items-stretch text-left'
    }`}
    style={{
      background: theme.sectionBackground,
      border: `1px solid ${tint('var(--color-surface)', 90)}`,
      boxShadow: `0 12px 24px ${theme.shadowColor}`,
    }}
  >
    {children}
  </div>
);

interface SessionButtonProps {
  theme: SetTheme;
  onClick: () => void;
  autoFocus?: boolean;
  disabled?: boolean;
  children: ReactNode;
}

/* flex-1 shares a row between two buttons; in a column it would squash the
   button to its text (a flex-basis of 0 wins over height), so min-h holds it. */
const buttonClass =
  'flex h-[52px] min-h-[52px] w-full flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-[16px] font-bold transition-transform hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none disabled:opacity-45 disabled:hover:translate-y-0';

export const SessionPrimaryButton = ({ theme, onClick, autoFocus, disabled, children }: SessionButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    autoFocus={autoFocus}
    disabled={disabled}
    className={`${buttonClass} text-white`}
    style={{ background: theme.accent }}
  >
    {children}
  </button>
);

export const SessionSecondaryButton = ({ theme, onClick, autoFocus, disabled, children }: SessionButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    autoFocus={autoFocus}
    disabled={disabled}
    className={buttonClass}
    style={{ background: theme.fieldBackground, color: theme.titleColor }}
  >
    {children}
  </button>
);

export const SettingsSection = ({
  title,
  theme,
  children,
}: {
  title: string;
  theme: SetTheme;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-2.5">
    <h3 className="text-[13px] font-bold tracking-wide uppercase" style={{ color: theme.mutedTextColor }}>
      {title}
    </h3>
    {children}
  </section>
);

export const SettingsToggle = ({
  label,
  checked,
  disabled = false,
  hint,
  theme,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  /** A short line under the label, e.g. why it can't be turned on. */
  hint?: string;
  theme: SetTheme;
  onChange: (value: boolean) => void;
}) => (
  <label
    className={`flex min-h-12 items-center justify-between gap-4 rounded-2xl px-4 py-2 ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
    style={{ background: theme.fieldBackground }}
  >
    <span className="flex min-w-0 flex-col">
      <span className="text-[15px] font-semibold" style={{ color: theme.titleColor }}>
        {label}
      </span>
      {hint && (
        <span className="text-[13px] font-medium" style={{ color: theme.mutedTextColor }}>
          {hint}
        </span>
      )}
    </span>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none disabled:cursor-not-allowed"
      style={{ background: checked ? theme.accent : 'rgba(0,0,0,0.15)' }}
    >
      <span
        className="absolute top-0.5 left-0.5 size-6 rounded-full bg-(--color-surface) shadow transition-transform"
        style={{ transform: checked ? 'translateX(20px)' : 'none' }}
      />
    </button>
  </label>
);
