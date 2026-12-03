/* Who can see a set: Private / By link / Public. Painted with the set's chosen
   theme in the wizard, so the selected pill follows the colour the user picked
   instead of standing out in the app blue. A line under the pills says what the
   selected choice means — "by link" is not obvious from its name alone. */
import { useTranslation } from 'react-i18next';

import { VISIBILITY_OPTIONS } from '@/components/create/visibilityOptions';
import type { SetTheme } from '@/lib/setColors';
import type { ShareVisibility } from '@/lib/sharing';

interface VisibilityPickerProps {
  value: ShareVisibility;
  onChange: (value: ShareVisibility) => void;
  theme: SetTheme;
  /** The group's accessible name. */
  label: string;
}

export const VisibilityPicker = ({ value, onChange, theme, label }: VisibilityPickerProps) => {
  const { t } = useTranslation();
  const selected = VISIBILITY_OPTIONS.find((o) => o.key === value) ?? VISIBILITY_OPTIONS[0];

  return (
    <div className="flex flex-col gap-2">
      <div
        className="inline-flex flex-wrap self-start rounded-2xl border p-1 transition-colors"
        style={{ background: theme.fieldBackground, borderColor: theme.softBorderColor }}
        role="radiogroup"
        aria-label={label}
      >
        {VISIBILITY_OPTIONS.map(({ key, labelKey, Icon }) => {
          const isSelected = key === value;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(key)}
              className={[
                'flex items-center gap-2 rounded-xl px-4 py-2 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2',
                isSelected ? '' : 'hover:bg-(--color-hover-wash)',
              ].join(' ')}
              style={
                isSelected
                  ? { background: theme.softAccent, color: theme.accent }
                  : { color: theme.mutedTextColor }
              }
            >
              <Icon size={16} weight={isSelected ? 'fill' : 'bold'} aria-hidden />
              {t(labelKey)}
            </button>
          );
        })}
      </div>
      <p className="text-[13px] font-medium" style={{ color: theme.mutedTextColor }}>
        {t(selected.hintKey)}
      </p>
    </div>
  );
};
