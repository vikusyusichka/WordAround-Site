/* Exam prep — the one place a skill (Reading, Writing, Listening, Speaking)
   is described for the screens: its name, icon and colour, and the format
   facts a tile shows. The facts come from the exam spec of the variant in
   view (IELTS Academic vs General Training), never from a copy here.

   Colours are the practice-mode tokens (see index.css, "The practice modes"),
   so a skill looks the same on every exam surface and follows light / dark.
   A surface sets them as CSS variables with `skillThemeVars`, and its
   children read only the variables — the Reading theme pattern. */
import type { CSSProperties } from 'react';

import { objectiveItemCount } from './scoring';
import type { ExamSkill, ExamVariant } from './types';

export interface SkillConfig {
  id: ExamSkill;
  labelKey: string;
  icon: string;
  /** Fills: buttons, progress bars, the icon disc. */
  color: string;
  /** The colour when it is text on a light tint. */
  textColor: string;
}

/** Display order of the tiles (2 × 2 on wide screens). */
export const SKILL_ORDER: ExamSkill[] = ['reading', 'writing', 'listening', 'speaking'];

export const SKILLS: Record<ExamSkill, SkillConfig> = {
  reading: {
    id: 'reading',
    labelKey: 'nav.reading',
    icon: 'book',
    color: 'var(--color-accent-cyan)',
    textColor: 'var(--color-accent-cyan-text)',
  },
  writing: {
    id: 'writing',
    labelKey: 'nav.writing',
    icon: 'pencil.and.scribble',
    color: 'var(--color-accent-periwinkle)',
    textColor: 'var(--color-accent-periwinkle-text)',
  },
  listening: {
    id: 'listening',
    labelKey: 'nav.listening',
    icon: 'headphones',
    color: 'var(--color-accent-indigo)',
    textColor: 'var(--color-accent-indigo-text)',
  },
  speaking: {
    id: 'speaking',
    labelKey: 'nav.speaking',
    icon: 'bubble.left.and.bubble.right',
    color: 'var(--color-accent-mint)',
    textColor: 'var(--color-accent-mint-text)',
  },
};

export const isExamSkill = (value: unknown): value is ExamSkill =>
  typeof value === 'string' && (SKILL_ORDER as string[]).includes(value);

/** The variables a skill surface sets; children use bg-(--skill-accent) etc. */
export const accentThemeVars = (color: string, textColor: string): CSSProperties =>
  ({
    '--skill-accent': color,
    '--skill-accent-soft': `color-mix(in srgb, ${color} 14%, transparent)`,
    '--skill-accent-text': textColor,
  }) as CSSProperties;

export const skillThemeVars = (skill: ExamSkill): CSSProperties =>
  accentThemeVars(SKILLS[skill].color, SKILLS[skill].textColor);

export interface SkillFormat {
  minutes: number;
  /** Marked questions (reading, listening); 0 for rubric-marked sections. */
  questions: number;
  /** Tasks or parts. */
  tasks: number;
}

/** Format facts for one skill in one variant; null when the variant has no
    section for it. */
export const skillFormat = (variant: ExamVariant, skill: ExamSkill): SkillFormat | null => {
  const section = variant.sections.find((s) => s.skill === skill);
  if (!section) return null;
  return {
    minutes: section.minutes + (section.prepMinutes ?? 0),
    questions: objectiveItemCount(section),
    tasks: section.tasks.length,
  };
};

/** The skills a variant tests, in tile order. */
export const variantSkills = (variant: ExamVariant): ExamSkill[] =>
  SKILL_ORDER.filter((skill) => variant.sections.some((s) => s.skill === skill));
