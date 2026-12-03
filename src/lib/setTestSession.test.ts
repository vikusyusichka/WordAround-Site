import { describe, expect, it } from 'vitest';

import type { Flashcard } from './models';
import {
  availableTypes,
  buildSetTest,
  DEFAULT_SET_TEST_SETTINGS,
  effectiveSettings,
  gradeSetTest,
  isQuestionCorrect,
  unansweredCount,
  type SetTestQuestion,
  type SetTestSettings,
} from './setTestSession';

const card = (id: string, word: string, translation: string): Flashcard => ({
  id,
  word,
  translation,
  example: '',
});

const cards: Flashcard[] = [
  card('a', 'cat', 'кіт'),
  card('b', 'dog', 'собака'),
  card('c', 'bird', 'птах'),
  card('d', 'fish', 'риба'),
  card('e', 'go, went', 'йти'),
  card('f', 'horse', 'кінь'),
];

/** A fixed, repeatable "random". */
const seeded = (seed = 7) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

const settings = (over: Partial<SetTestSettings> = {}): SetTestSettings => ({
  ...DEFAULT_SET_TEST_SETTINGS,
  count: 6,
  ...over,
});

describe('setTestSession', () => {
  it('deals the kinds out evenly and groups them, easiest first', () => {
    const test = buildSetTest(cards, settings(), seeded());
    expect(test).toHaveLength(6);
    expect(test.map((q) => q.type)).toEqual([
      'trueFalse',
      'trueFalse',
      'choice',
      'choice',
      'written',
      'written',
    ]);
    expect(test.map((q) => q.index)).toEqual([0, 1, 2, 3, 4, 5]);
    /* Every card at most once. */
    expect(new Set(test.map((q) => q.cardId)).size).toBe(6);
  });

  it('asks the chosen side and expects the other', () => {
    const [q] = buildSetTest([cards[0], cards[1]], settings({ count: 1, types: ['written'], direction: 'translationToWord' }), seeded());
    const source = cards.find((c) => c.id === q.cardId) as Flashcard;
    expect(q.prompt).toBe(source.translation);
    expect(q.expected).toBe(source.word);
  });

  it('a multiple-choice question has the right answer among different options', () => {
    const test = buildSetTest(cards, settings({ types: ['choice'] }), seeded());
    for (const q of test) {
      expect(q.options).toContain(q.expected);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('a false pairing shows another card’s answer, never the right one', () => {
    const test = buildSetTest(cards, settings({ types: ['trueFalse'] }), seeded(3));
    expect(test.some((q) => !q.pairIsTrue)).toBe(true);
    for (const q of test) {
      if (q.pairIsTrue) expect(q.pairedAnswer).toBe(q.expected);
      else expect(q.pairedAnswer).not.toBe(q.expected);
    }
  });

  it('caps the count at the cards there are, and skips half-empty cards', () => {
    const withBlank = [...cards, card('x', 'empty', ' ')];
    const fitted = effectiveSettings(settings({ count: 99 }), withBlank);
    expect(fitted.count).toBe(6);
    expect(buildSetTest(withBlank, fitted, seeded()).some((q) => q.cardId === 'x')).toBe(false);
    expect(effectiveSettings(settings({ count: 0 }), cards).count).toBe(1);
  });

  it('a set with one answer only can only be written', () => {
    const same = [card('a', 'cat', 'кіт'), card('b', 'kitty', 'кіт')];
    expect(availableTypes(same, 'wordToTranslation')).toEqual(['written']);
    expect(effectiveSettings(settings({ types: ['choice'] }), same).types).toEqual(['written']);
  });

  it('marks each kind', () => {
    const tf: SetTestQuestion = {
      index: 0,
      cardId: 'a',
      type: 'trueFalse',
      prompt: 'cat',
      expected: 'кіт',
      options: [],
      pairedAnswer: 'собака',
      pairIsTrue: false,
    };
    expect(isQuestionCorrect(tf, 'false')).toBe(true);
    expect(isQuestionCorrect(tf, 'true')).toBe(false);
    expect(isQuestionCorrect(tf, undefined)).toBe(false);

    const written: SetTestQuestion = { ...tf, type: 'written', prompt: 'йти', expected: 'go, went' };
    expect(isQuestionCorrect(written, '  Went ')).toBe(true);
    expect(isQuestionCorrect(written, 'gone')).toBe(false);
  });

  it('grades the whole test, counting blanks as wrong', () => {
    const test = buildSetTest(cards, settings(), seeded());
    const answers: Record<number, string> = {};
    for (const q of test.slice(0, 3)) {
      answers[q.index] = q.type === 'trueFalse' ? String(q.pairIsTrue) : q.expected;
    }
    expect(unansweredCount(test, answers)).toBe(3);
    const result = gradeSetTest(test, answers);
    expect(result).toMatchObject({ correct: 3, total: 6, percent: 50 });
    expect(result.items.filter((i) => !i.correct).every((i) => i.given === '')).toBe(true);
  });
});
