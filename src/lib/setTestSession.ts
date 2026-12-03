/* Test — a set turned into a test, in the spirit of a "test" mode: a number of
   questions of the chosen kinds, all on one page, answered in any order and
   marked only when the whole test is handed in.

   Kinds of question:
   - True / false: a prompt and an answer side by side — is this the pair?
   - Multiple choice: the right answer among up to three others from the set.
   - Written: type the answer (checked like Memorize: case, accents and extra
     spaces don't matter; "go, went" accepts either piece).

   Questions are grouped by kind, easiest first, so the page reads as a paper
   test does. Unlike Memorize, a test changes no card progress: it measures,
   it doesn't teach.

   All pure: randomness comes in as `random`, so a test can pin it. */
import {
  answerOf,
  buildOptions,
  isAnswerCorrect,
  normalizeAnswer,
  promptOf,
  shuffled,
  type MemorizeDirection,
} from '@/lib/memorizeSession';
import type { Flashcard } from '@/lib/models';

export type SetTestQuestionType = 'trueFalse' | 'choice' | 'written';

/** Display order of the groups — easiest first. */
export const SET_TEST_TYPES: SetTestQuestionType[] = ['trueFalse', 'choice', 'written'];

export const MAX_SET_TEST_QUESTIONS = 50;

export interface SetTestSettings {
  /** How many questions; capped at the number of cards. */
  count: number;
  direction: MemorizeDirection;
  types: SetTestQuestionType[];
}

export const DEFAULT_SET_TEST_SETTINGS: SetTestSettings = {
  count: 20,
  direction: 'wordToTranslation',
  types: ['trueFalse', 'choice', 'written'],
};

export interface SetTestQuestion {
  /** Position in the test, from 0. */
  index: number;
  cardId: string;
  type: SetTestQuestionType;
  /** The side shown. */
  prompt: string;
  /** The right answer (the other side of the card). */
  expected: string;
  /** Multiple choice: the options in display order. */
  options: string[];
  /** True / false: the answer shown beside the prompt, and whether it is the
      card's own. */
  pairedAnswer: string;
  pairIsTrue: boolean;
}

/** Answers by question index. True / false is answered 'true' or 'false'. */
export type SetTestAnswers = Record<number, string>;

export interface SetTestReviewItem {
  question: SetTestQuestion;
  given: string;
  correct: boolean;
}

export interface SetTestResult {
  correct: number;
  total: number;
  /** Whole percent, 0–100. */
  percent: number;
  items: SetTestReviewItem[];
}

// MARK: - What a set allows

/** How many different answers the set has, once normalised. */
const distinctAnswers = (cards: Flashcard[], direction: MemorizeDirection): number =>
  new Set(cards.map((c) => normalizeAnswer(answerOf(c, direction))).filter(Boolean)).size;

/** Cards that can be asked at all: both sides filled in. */
export const testableCards = (cards: Flashcard[]): Flashcard[] =>
  cards.filter((c) => c.word.trim() && c.translation.trim());

/** The kinds a set can be tested with: multiple choice and true / false need
    at least two different answers to have a wrong one to show. */
export const availableTypes = (
  cards: Flashcard[],
  direction: MemorizeDirection,
): SetTestQuestionType[] =>
  distinctAnswers(testableCards(cards), direction) >= 2 ? [...SET_TEST_TYPES] : ['written'];

/** The settings as they can actually be played on this set. */
export const effectiveSettings = (
  settings: SetTestSettings,
  cards: Flashcard[],
): SetTestSettings => {
  const available = availableTypes(cards, settings.direction);
  const types = SET_TEST_TYPES.filter((t) => settings.types.includes(t) && available.includes(t));
  const max = Math.min(testableCards(cards).length, MAX_SET_TEST_QUESTIONS);
  return {
    direction: settings.direction,
    types: types.length > 0 ? types : ['written'],
    count: Math.max(Math.min(Math.round(settings.count) || 0, max), Math.min(1, max)),
  };
};

// MARK: - Building

/** A different answer from the set for a false pairing, or null if none. */
const otherAnswer = (
  card: Flashcard,
  cards: Flashcard[],
  direction: MemorizeDirection,
  random: () => number,
): string | null => {
  const own = normalizeAnswer(answerOf(card, direction));
  const pool = cards
    .filter((c) => c.id !== card.id)
    .map((c) => answerOf(c, direction).trim())
    .filter((text) => text && normalizeAnswer(text) !== own);
  if (pool.length === 0) return null;
  return pool[Math.floor(random() * pool.length)] ?? pool[0];
};

/**
 * The test: `count` cards picked at random, each asked once, the kinds dealt
 * out in turn (so 20 questions of three kinds are 7 + 7 + 6), then grouped by
 * kind. Pass the result of `effectiveSettings`.
 */
export const buildSetTest = (
  allCards: Flashcard[],
  settings: SetTestSettings,
  random: () => number = Math.random,
): SetTestQuestion[] => {
  const cards = testableCards(allCards);
  const picked = shuffled(cards, random).slice(0, settings.count);
  const dealt = picked.map((card, i) => ({
    card,
    type: settings.types[i % settings.types.length] ?? 'written',
  }));
  const ordered = SET_TEST_TYPES.flatMap((type) => dealt.filter((d) => d.type === type));

  return ordered.map(({ card, type }, index) => {
    const expected = answerOf(card, settings.direction).trim();
    const base: SetTestQuestion = {
      index,
      cardId: card.id,
      type,
      prompt: promptOf(card, settings.direction).trim(),
      expected,
      options: [],
      pairedAnswer: '',
      pairIsTrue: true,
    };
    if (type === 'choice') {
      return { ...base, options: buildOptions(card, cards, settings.direction, random) };
    }
    if (type === 'trueFalse') {
      const wrong = random() < 0.5 ? otherAnswer(card, cards, settings.direction, random) : null;
      return wrong
        ? { ...base, pairedAnswer: wrong, pairIsTrue: false }
        : { ...base, pairedAnswer: expected, pairIsTrue: true };
    }
    return base;
  });
};

// MARK: - Marking

export const isQuestionCorrect = (question: SetTestQuestion, given: string | undefined): boolean => {
  if (given === undefined) return false;
  if (question.type === 'trueFalse') return given === String(question.pairIsTrue);
  if (question.type === 'choice') return normalizeAnswer(given) === normalizeAnswer(question.expected);
  return isAnswerCorrect(given, question.expected);
};

/** True when the question has an answer worth handing in. */
export const isAnswered = (answers: SetTestAnswers, index: number): boolean =>
  (answers[index] ?? '').trim().length > 0;

export const unansweredCount = (questions: SetTestQuestion[], answers: SetTestAnswers): number =>
  questions.filter((q) => !isAnswered(answers, q.index)).length;

export const gradeSetTest = (
  questions: SetTestQuestion[],
  answers: SetTestAnswers,
): SetTestResult => {
  const items = questions.map((question) => {
    const given = answers[question.index] ?? '';
    return { question, given, correct: isQuestionCorrect(question, given) };
  });
  const correct = items.filter((i) => i.correct).length;
  const total = questions.length;
  return {
    correct,
    total,
    percent: total === 0 ? 0 : Math.round((correct / total) * 100),
    items,
  };
};
