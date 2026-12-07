/* "Quick note" and "Quick mistake" — the two capture buttons in the header of
   both the notes home and a topic screen.

   Each carries its note type's own colour and icon (NOTE_TYPE_META), so the
   button looks like the card it produces: blue for a standard note, the
   mistake rose for a correction. Tinted rather than filled — the solid fill
   belongs to "New note", which is the primary action on both
   screens, and three solid buttons in a row would have no primary at all.

   The label is a darkened mix of the same hue rather than the hue itself:
   The blue and the rose are pill colours, and at button-label size on a light
   fill neither clears 4.5:1. The icon keeps the full colour. What the hue is
   darkened WITH is a variable, because on a dark ground it has to be
   lightened instead.

   The tone travels as CSS variables because a hover colour cannot be an
   inline style. */
import { useTranslation } from 'react-i18next';

import { NotePencil, Plus, WarningCircle } from '@phosphor-icons/react';

import { Icon } from '@/components/primitives/Icon';
import { MoreMenu } from '@/components/primitives/MoreMenu';
import { NOTE_TYPE_META } from '@/lib/grammarMeta';
import { mix, tint } from '@/lib/colorMix';

interface QuickCaptureButtonsProps {
  onQuickNote: () => void;
  onQuickMistake: () => void;
}

export const QuickCaptureButtons = ({
  onQuickNote,
  onQuickMistake,
}: QuickCaptureButtonsProps) => {
  const { t } = useTranslation();

  return (
    <>
      <QuickCaptureButton
        color={NOTE_TYPE_META.standard.color}
        icon={NOTE_TYPE_META.standard.icon}
        label={t('writing.grammar.quickNote.button')}
        onClick={onQuickNote}
      />
      <QuickCaptureButton
        color={NOTE_TYPE_META.mistake.color}
        icon={NOTE_TYPE_META.mistake.icon}
        label={t('writing.grammar.quickMistake.button')}
        onClick={onQuickMistake}
      />
    </>
  );
};

/* On a phone the header's three buttons (quick note, quick mistake and the
   screen's main "New …") wrapped onto two rows above the content. There it is
   one "+ Add" that offers the three (QA); from `sm` up the buttons stay. */
export const QuickCaptureMenu = ({
  onQuickNote,
  onQuickMistake,
  primary,
  className = '',
}: QuickCaptureButtonsProps & {
  /** The screen's main create action: New topic on Notes, New note in a topic. */
  primary: { label: string; onSelect: () => void };
  className?: string;
}) => {
  const { t } = useTranslation();
  return (
    <MoreMenu
      label={t('writing.grammar.addMenu')}
      align="left"
      className={className}
      trigger={{
        content: (
          <>
            <Plus size={18} weight="bold" aria-hidden />
            {t('writing.grammar.addMenu')}
          </>
        ),
        className:
          'flex h-11 items-center gap-2 rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[15px] font-semibold text-white transition-transform active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none',
      }}
      items={[
        { label: primary.label, icon: Plus, onSelect: primary.onSelect },
        { label: t('writing.grammar.quickNote.button'), icon: NotePencil, onSelect: onQuickNote },
        { label: t('writing.grammar.quickMistake.button'), icon: WarningCircle, onSelect: onQuickMistake },
      ]}
    />
  );
};

interface QuickCaptureButtonProps {
  color: string;
  icon: string;
  label: string;
  onClick: () => void;
}

const QuickCaptureButton = ({ color, icon, label, onClick }: QuickCaptureButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    style={
      {
        '--tone': color,
        '--tone-text': mix(color, 58, 'var(--color-tone-mix)'),
        '--tone-bg': tint(color, 10.2),
        '--tone-hover': tint(color, 18),
        '--tone-border': tint(color, 23.9),
      } as React.CSSProperties
    }
    className="flex h-11 items-center gap-2 rounded-2xl border border-(--tone-border) bg-(--tone-bg) px-4 text-[14px] font-semibold text-(--tone-text) shadow-[0_2px_8px_rgba(0,0,0,0.04)] transition-colors hover:bg-(--tone-hover) focus-visible:ring-2 focus-visible:ring-(--tone) focus-visible:outline-none md:text-[15px]"
  >
    <Icon name={icon} className="size-[17px] text-(--tone)" />
    {label}
  </button>
);
