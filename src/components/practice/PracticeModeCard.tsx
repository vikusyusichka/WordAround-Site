/* One practice-mode card — icon circle, title/subtitle, arrow circle,
   decorative blob. Shared by all four modules on purpose: iOS defines
   WritingMenuCardView / ReadingModeCardView / ListeningModeCardView /
   SpeakingModeCardView separately but with *identical* geometry, so one
   component against the --*-mode-* tokens is the faithful port.
   `disabled` dims the card, drops the arrow and disables the click.

   On a phone it is a compact row — icon, words, arrow — instead of a tall
   tile: six tiles of ~160 px put the last modes a long scroll down (QA). */
import { StatBlobShape } from '@/components/home/blobs';
import { Icon } from '@/components/primitives/Icon';
import { tint } from '@/lib/colorMix';

interface PracticeModeCardProps {
  title: string;
  subtitle: string;
  iconSystemName: string;
  accentColor: string;
  blobColor: string;
  disabled?: boolean;
  comingSoonLabel?: string;
  onClick?: () => void;
}

export const PracticeModeCard = ({
  title,
  subtitle,
  iconSystemName,
  accentColor,
  blobColor,
  disabled,
  comingSoonLabel,
  onClick,
}: PracticeModeCardProps) => {
  const inner = (
    <div
      className={`relative flex h-full w-full flex-row items-center gap-3.5 overflow-hidden max-sm:px-4 max-sm:py-3.5 sm:flex-col sm:items-stretch sm:gap-0 rounded-(--radius-mode-card) border border-(--color-surface-border) bg-(--color-surface-card) p-(--spacing-mode-card-pad) text-left shadow-[0_4px_10px_var(--shadow-color-fc)] sm:min-h-(--size-mode-card-min-h) ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      {/* Bottom-right blob, pushed out past the corner and clipped (iOS
          ZStack(.bottomTrailing) + offset x/y). */}
      <div
        className="pointer-events-none absolute h-(--size-mode-blob-h) w-(--size-mode-blob-w) max-sm:hidden"
        style={{
          bottom: 'calc(var(--spacing-mode-blob-y) * -1)',
          right: 'calc(var(--spacing-mode-blob-x) * -1)',
        }}
      >
        <StatBlobShape color={blobColor} opacity={0.72} className="size-full" />
      </div>

      <div
        className="grid size-(--size-mode-icon-circle) shrink-0 place-items-center rounded-full"
        style={{ background: tint(accentColor, 12.2) }}
      >
        <Icon
          name={iconSystemName}
          className="size-(--size-mode-icon)"
          style={{ color: accentColor }}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:mt-auto sm:flex-none sm:pt-2.5">
        <span className="text-(length:--text-mode-title) font-bold leading-tight text-(--color-primary-blue-dark)">
          {title}
        </span>
        <span className="text-(length:--text-mode-subtitle) font-medium leading-snug text-(--color-text-secondary)">
          {subtitle}
        </span>
        {comingSoonLabel && (
          <span
            className="mt-1.5 inline-flex w-fit rounded-full bg-black/5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide"
            style={{ color: accentColor }}
          >
            {comingSoonLabel}
          </span>
        )}
      </div>

      {!disabled && (
        <div className="flex shrink-0 justify-end sm:mt-2.5">
          <div
            className="grid size-(--size-mode-arrow-circle) place-items-center rounded-full"
            style={{ background: tint(accentColor, 12.2) }}
          >
            <Icon
              name="arrow.right"
              className="size-(--size-mode-arrow-icon)"
              style={{ color: accentColor }}
            />
          </div>
        </div>
      )}
    </div>
  );

  if (disabled) {
    return (
      <div aria-disabled className="block w-full">
        {inner}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="group block w-full rounded-(--radius-mode-card) text-left transition-transform active:scale-[0.995] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      {inner}
    </button>
  );
};
