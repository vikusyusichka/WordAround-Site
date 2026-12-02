/* One source of truth for the colours of the four Reading modes.

   Each mode's page sets these as CSS variables (see ReadingModePage), and every
   Reading component — cards, Continue / Read again buttons, progress bars,
   chips, the language picker, the reader — reads only the variables. A
   component therefore takes the colour of the mode it is shown in, and a
   From Sets card can no longer come out teal. */
import type { CSSProperties } from 'react';

export type ReadingThemeKey = 'myTexts' | 'fromSets' | 'story' | 'speed';

export interface ReadingModeTheme {
  /** Fills: selected chips, buttons, progress fill. */
  accent: string;
  /** Tints: progress track, chip backgrounds. */
  accentSoft: string;
  /** Text and headings drawn in the mode's colour. */
  text: string;
}

const soft = (color: string) => `color-mix(in srgb, ${color} 14%, transparent)`;

const theme = (accent: string, text: string): ReadingModeTheme => ({
  accent,
  accentSoft: soft(accent),
  text,
});

export const READING_MODE_THEME: Record<ReadingThemeKey, ReadingModeTheme> = {
  myTexts: theme('var(--color-accent-cyan)', 'var(--color-accent-cyan-text)'),
  fromSets: theme('var(--color-orange-accent)', 'var(--color-orange-title)'),
  story: theme('var(--color-accent-rose)', 'var(--color-accent-rose-text)'),
  speed: theme('var(--color-accent-coral)', 'var(--color-accent-coral-text)'),
};

/** readingItems.modeID → theme. Unknown ids (none today) read as My Texts. */
export const readingThemeKeyForModeId = (modeID: string): ReadingThemeKey => {
  switch (modeID) {
    case 'reading-from-sets':
      return 'fromSets';
    case 'story-mode':
      return 'story';
    case 'speed-reading':
      return 'speed';
    default:
      return 'myTexts';
  }
};

/** The variables a mode's page sets. The --color-primary-* overrides are the
    ones ContentContainer's `accent` already used, so shared practice
    components (OptionPill, StartButton, SetupSection) follow the mode too. */
export const readingThemeVars = (key: ReadingThemeKey): CSSProperties => {
  const t = READING_MODE_THEME[key];
  return {
    '--reading-accent': t.accent,
    '--reading-accent-soft': t.accentSoft,
    '--reading-accent-text': t.text,
    '--color-primary-blue': t.accent,
    '--color-primary-blue-solid': t.accent,
    '--color-home-brand': t.accent,
    '--color-primary-blue-dark': t.text,
  } as CSSProperties;
};

/** For props that take a colour string (OptionPill, StartButton, …). */
export const READING_ACCENT = 'var(--reading-accent)';
export const READING_ACCENT_TEXT = 'var(--reading-accent-text)';
