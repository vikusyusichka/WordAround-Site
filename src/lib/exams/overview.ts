/* Exam page — what the skill tiles, the numbered lists and "Recent results"
   show, worked out from the catalog and the learner's data. Pure, so the
   counting rules are tested without Firebase.

   Two views share these shapes:
   - General: the official practice items (catalog) and the results the
     learner entered for them (examAttempts).
   - Own: the learner's own tests for this exam (customTests) and their
     attempts at them. */
import type { CustomTestAttempt } from '@/lib/customTests/customTestStorage';
import type { CustomTest } from '@/lib/customTests/model';

import { attemptScore, formatSectionScore, sectionMax } from './display';
import type { ExamAttempt, ItemStatus, ItemStatusMap } from './examStorage';
import { officialTestsFor, type OfficialTest } from './officialTests';
import type { ExamSkill, ExamSpec, ExamVariant } from './types';

export type ExamView = 'general' | 'own';

export const parseView = (value: unknown): ExamView | undefined => (value === 'own' ? 'own' : undefined);

/* ── General ────────────────────────────────────────────────────────────── */

/** Official items for one skill: full practice tests first, then sample tasks
    by question type (the catalog's own order). An item tied to no skill (a
    whole-exam test) belongs to every skill. */
export const officialItemsForSkill = (
  examId: string,
  variantId: string,
  skill: ExamSkill,
  tests?: OfficialTest[],
): OfficialTest[] =>
  officialTestsFor(examId, variantId, tests).filter((test) => test.skill === skill || test.skill === null);

export const itemStatus = (statuses: ItemStatusMap | undefined, itemId: string): ItemStatus | 'notStarted' =>
  statuses?.[itemId] ?? 'notStarted';

export interface Progress {
  done: number;
  total: number;
}

export const officialProgress = (items: OfficialTest[], statuses: ItemStatusMap | undefined): Progress => ({
  done: items.filter((item) => statuses?.[item.id] === 'done').length,
  total: items.length,
});

/** The newest score the learner entered for a skill in this variant. */
export const latestSkillScore = (
  attempts: ExamAttempt[],
  variant: ExamVariant,
  skill: ExamSkill,
): string | null => {
  const section = variant.sections.find((s) => s.skill === skill);
  if (!section) return null;
  const latest = [...attempts]
    .filter((a) => a.variantId === variant.id && a.sectionScores[section.id] !== undefined)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  return latest ? formatSectionScore(section, latest.sectionScores[section.id]) : null;
};

export interface ResultEntry {
  /** Unique per row (an attempt can give several rows). */
  key: string;
  createdAt: number;
  /** What the learner called it, or the own test's title; null = unnamed. */
  title: string | null;
  /** null = the overall result (General) or a test without a skill (Own). */
  skill: ExamSkill | null;
  score: number;
  max: number;
  /** The score as the exam prints it: "6.5", "38 / 100", "72%". */
  label: string;
}

/** Newest first. A complete attempt is one Overall row; a partial one gives a
    row per section entered. */
export const officialResults = (attempts: ExamAttempt[], variant: ExamVariant): ResultEntry[] =>
  [...attempts]
    .filter((a) => a.variantId === variant.id)
    .sort((a, b) => b.createdAt - a.createdAt)
    .flatMap((attempt): ResultEntry[] => {
      const title = attempt.label?.trim() || null;
      const overall = attemptScore(attempt);
      if (attempt.result && overall !== null) {
        return [
          {
            key: attempt.id,
            createdAt: attempt.createdAt,
            title,
            skill: null,
            score: overall,
            max: variant.overall.max,
            label: attempt.result.kind === 'band' ? overall.toFixed(1) : `${overall} / ${variant.overall.max}`,
          },
        ];
      }
      return variant.sections
        .filter((section) => attempt.sectionScores[section.id] !== undefined)
        .map((section) => {
          const score = attempt.sectionScores[section.id];
          const max = sectionMax(section);
          return {
            key: `${attempt.id}:${section.id}`,
            createdAt: attempt.createdAt,
            title,
            skill: section.skill,
            score,
            max,
            label: formatSectionScore(section, score),
          };
        });
    });

/* ── Own ────────────────────────────────────────────────────────────────── */

/** Own tests that belong on this exam's page: the ones made for it, plus the
    ones written before tests had an exam (field missing) in the exam's
    language. A test saved as "not for an exam" (null) stays off. */
export const ownTestsForExam = (tests: CustomTest[], exam: ExamSpec): CustomTest[] =>
  tests.filter((test) => test.exam === exam.id || (test.exam === undefined && test.languageId === exam.languageId));

export const ownTestsForSkill = (tests: CustomTest[], skill: ExamSkill | null): CustomTest[] =>
  tests.filter((test) => (test.skill ?? null) === skill);

/** testId → the learner's newest attempt at it. */
export const latestAttemptByTest = (attempts: CustomTestAttempt[]): Map<string, CustomTestAttempt> => {
  const out = new Map<string, CustomTestAttempt>();
  for (const attempt of attempts) {
    const seen = out.get(attempt.testId);
    if (!seen || attempt.createdAt > seen.createdAt) out.set(attempt.testId, attempt);
  }
  return out;
};

export const ownProgress = (tests: CustomTest[], latest: Map<string, CustomTestAttempt>): Progress => ({
  done: tests.filter((test) => latest.has(test.id)).length,
  total: tests.length,
});

/** The newest own-test score for these tests, e.g. "72%". */
export const latestOwnScore = (tests: CustomTest[], latest: Map<string, CustomTestAttempt>): string | null => {
  const newest = tests
    .map((test) => latest.get(test.id))
    .filter((a): a is CustomTestAttempt => a !== undefined)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  return newest ? `${newest.percent}%` : null;
};

export const ownResults = (attempts: CustomTestAttempt[], tests: CustomTest[]): ResultEntry[] => {
  const byId = new Map(tests.map((test) => [test.id, test]));
  return [...attempts]
    .filter((attempt) => byId.has(attempt.testId))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((attempt) => ({
      key: attempt.id,
      createdAt: attempt.createdAt,
      title: byId.get(attempt.testId)?.title || attempt.testTitle || null,
      skill: byId.get(attempt.testId)?.skill ?? null,
      score: attempt.percent,
      max: 100,
      label: `${attempt.percent}%`,
    }));
};
