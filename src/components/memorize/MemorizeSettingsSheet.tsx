/* Memorize settings — the gear in the top bar. Answer direction, which steps
   to ask, whether mastered cards come along, and sound. Changing what is asked
   starts the session over (the dialog says so before saving); sound alone
   applies in place. */
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from '@phosphor-icons/react';

import { changesSession } from '@/hooks/useMemorize';
import type { MemorizeSettings } from '@/lib/memorizeSession';
import type { SetTheme } from '@/lib/setColors';

interface MemorizeSettingsSheetProps {
  settings: MemorizeSettings;
  theme: SetTheme;
  /** A session is under way, so a change that restarts it should say so. */
  hasProgress: boolean;
  onSave: (next: MemorizeSettings) => void;
  onClose: () => void;
}

export const MemorizeSettingsSheet = ({
  settings,
  theme,
  hasProgress,
  onSave,
  onClose,
}: MemorizeSettingsSheetProps) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(settings);
  const restarts = hasProgress && changesSession(settings, draft);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pill = (active: boolean, label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="h-12 flex-1 rounded-2xl px-3 text-[15px] font-bold transition-colors focus-visible:outline-none"
      style={
        active
          ? { background: theme.accent, color: '#fff' }
          : { background: theme.fieldBackground, color: theme.mutedTextColor }
      }
    >
      {label}
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
      style={{ background: 'rgba(20, 24, 40, 0.32)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('memorize.settings.title')}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-[480px] flex-col gap-5 overflow-y-auto rounded-t-[28px] bg-(--color-surface) p-6 shadow-[0_24px_60px_rgba(20,24,40,0.18)] sm:rounded-[28px]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-bold" style={{ color: theme.titleColor }}>
            {t('memorize.settings.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('study.close')}
            className="grid size-10 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none"
            style={{ color: theme.mutedTextColor }}
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <Section title={t('memorize.settings.answerWith')} theme={theme}>
          <div className="flex gap-2.5">
            {pill(draft.direction === 'wordToTranslation', t('memorize.settings.withTranslation'), () =>
              setDraft({ ...draft, direction: 'wordToTranslation' }),
            )}
            {pill(draft.direction === 'translationToWord', t('memorize.settings.withWord'), () =>
              setDraft({ ...draft, direction: 'translationToWord' }),
            )}
          </div>
        </Section>

        <Section title={t('memorize.settings.questionTypes')} theme={theme}>
          <Toggle
            label={t('memorize.settings.choice')}
            checked={draft.choice}
            /* At least one step has to stay on. */
            disabled={draft.choice && !draft.written}
            theme={theme}
            onChange={(choice) => setDraft({ ...draft, choice })}
          />
          <Toggle
            label={t('memorize.settings.written')}
            checked={draft.written}
            disabled={draft.written && !draft.choice}
            theme={theme}
            onChange={(written) => setDraft({ ...draft, written })}
          />
        </Section>

        <Section title={t('memorize.settings.options')} theme={theme}>
          <Toggle
            label={t('memorize.settings.includeMastered')}
            checked={draft.includeMastered}
            theme={theme}
            onChange={(includeMastered) => setDraft({ ...draft, includeMastered })}
          />
          <Toggle
            label={t('memorize.settings.sound')}
            checked={draft.sound}
            theme={theme}
            onChange={(sound) => setDraft({ ...draft, sound })}
          />
        </Section>

        {restarts && (
          <p className="text-[14px] leading-snug font-semibold" style={{ color: theme.mutedTextColor }}>
            {t('memorize.settings.restartNote')}
          </p>
        )}

        <button
          type="button"
          onClick={() => {
            onSave(draft);
            onClose();
          }}
          className="h-[52px] w-full rounded-2xl text-[16px] font-bold text-white focus-visible:outline-none"
          style={{ background: theme.accent }}
        >
          {restarts ? t('memorize.settings.saveAndRestart') : t('memorize.settings.save')}
        </button>
      </div>
    </div>
  );
};

const Section = ({ title, theme, children }: { title: string; theme: SetTheme; children: ReactNode }) => (
  <section className="flex flex-col gap-2.5">
    <h3 className="text-[13px] font-bold tracking-wide uppercase" style={{ color: theme.mutedTextColor }}>
      {title}
    </h3>
    {children}
  </section>
);

const Toggle = ({
  label,
  checked,
  disabled = false,
  theme,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  theme: SetTheme;
  onChange: (value: boolean) => void;
}) => (
  <label
    className={`flex min-h-12 items-center justify-between gap-4 rounded-2xl px-4 py-2 ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
    style={{ background: theme.fieldBackground }}
  >
    <span className="text-[15px] font-semibold" style={{ color: theme.titleColor }}>
      {label}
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
