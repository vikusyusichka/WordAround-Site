/* Shared sets, folders and tests in the shape the library cards (SetItem)
   draw, so a shared item looks like the same thing in someone's own library.
   The subtitle is passed in already translated, keeping this pure. */
import type { HomeSetPreviewItem } from '@/lib/homeTypes';
import type { SetIconType } from '@/lib/models';
import { themeForHex } from '@/lib/setColors';

interface PreviewSource {
  id: string;
  title: string;
  colorHex: string;
  /** Sets have their own icon; folders and tests get a fixed one. */
  icon?: SetIconType;
}

export const previewOfShared = (
  item: PreviewSource,
  subtitle: string,
  fallbackIcon = 'rectangle.stack.fill',
): HomeSetPreviewItem => {
  const theme = themeForHex(item.colorHex);
  return {
    id: item.id,
    title: item.title,
    subtitle,
    iconSystemName: item.icon?.type === 'systemName' ? item.icon.value : fallbackIcon,
    currentValue: 0,
    totalValue: 1,
    unit: 'cards',
    progress: 0,
    accentColor: theme.accent,
    accentTextColor: theme.accentText,
    backgroundColor: theme.bg,
    progressBackgroundColor: theme.soft,
    titleColor: 'var(--color-cs-dark-text)',
    valueColor: theme.accent,
    subtitleColor: 'var(--color-text-secondary)',
    iconBackground: theme.accent,
    blobColor: theme.soft,
  };
};
