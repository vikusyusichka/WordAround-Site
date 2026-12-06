/* Maps a FlashcardSet to the display shape used by SetItem / ProgressCard —
   web port of HomeSetPreviewMapper / SetsListViewModel.makePreviewItem. Colors
   come from the set's theme; a readable dark title works across all 6 colors. */
import type { HomeSetPreviewItem } from '@/lib/homeTypes';
import type { FlashcardSet } from '@/lib/models';
import { themeForHex } from '@/lib/setColors';

const iconName = (set: FlashcardSet): string =>
  set.icon.type === 'systemName' ? set.icon.value : 'rectangle.stack.fill';

/** `subtitleFallback` is the translated "N cards" string, used when the set has
    no description (keeps this mapper pure / i18n-agnostic). `masteredCount` is
    how many of its cards are Mastered — the same number the set page shows —
    for screens that read the set's progress; the rest leave it at 0. */
export const mapSetToPreview = (
  set: FlashcardSet,
  subtitleFallback: string,
  masteredCount = 0,
): HomeSetPreviewItem => {
  const theme = themeForHex(set.colorHex);
  const total = Math.max(set.cards.length, 1);
  const done = Math.min(Math.max(masteredCount, 0), set.cards.length);
  return {
    id: set.id,
    title: set.title,
    subtitle: set.description.trim() || subtitleFallback,
    iconSystemName: iconName(set),
    currentValue: done,
    totalValue: total,
    unit: 'cards',
    progress: done / total,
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
