import { describe, expect, it } from 'vitest';

import {
  accuracy,
  answerVariants,
  buildOptions,
  continueSession,
  currentQuestion,
  DEFAULT_MEMORIZE_SETTINGS,
  hardCardIds,
  isAnswerCorrect,
  learnedCount,
  nextRound,
  normalizeAnswer,
  restoreSession,
  ROUND_SIZE,
  sessionOrder,
  sessionProgress,
  sessionStages,
  startSession,
  stillLearningThisRound,
  submitAnswer,
  type MemorizeSettings,
  type MemorizeState,
} from './memorizeSession';
import type { Flashcard } from './models';

const card = (id: string, word = id, translation = `${id}-tr`): Flashcard => ({
  id,
  word,
  translation,
  example: '',
});

const deck = (n: number) => Array.from({ length: n }, (_, i) => card(`c${i}`));
/** A fixed sequence of "random" numbers, repeating. */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};
const ctx = (allCards: Flashcard[], random = seq(0.9)) => ({ allCards, random });

/** Answer the current question correctly (or with `given`) and move on. */
const answer = (s: MemorizeState, allCards: Flashcard[], given?: string, random = seq(0.9)) => {
  const q = currentQuestion(s);
  if (!q) throw new Error('no question');
  const c = allCards.find((x) => x.id === q.cardId) as Flashcard;
  const text = given ?? (s.direction === 'wordToTranslation' ? c.translation : c.word);
  const judged = submitAnswer(s, text, allCards);
  return continueSession(judged, ctx(allCards, random));
};

describe('checking a typed answer', () => {
  it('ignores case, accents and surrounding spaces', () => {
    expect(normalizeAnswer('  Café  ')).toBe('cafe');
    expect(isAnswerCorrect(' CAFE ', 'café')).toBe(true);
    expect(isAnswerCorrect('nino', 'Niño')).toBe(true);
    expect(isAnswerCorrect('Привіт', 'привіт')).toBe(true);
  });

  it('accepts any variant split by "/" or ","', () => {
    expect(answerVariants('все/весь')).toEqual(['все/весь', 'все', 'весь']);
    expect(isAnswerCorrect('весь', 'все/весь')).toBe(true);
    expect(isAnswerCorrect('все', 'все / весь')).toBe(true);
    expect(isAnswerCorrect('went', 'go, went')).toBe(true);
    expect(isAnswerCorrect('все/весь', 'все/весь')).toBe(true);
  });

  it('treats curly and straight apostrophes alike', () => {
    expect(isAnswerCorrect("п'ять", 'п’ять')).toBe(true);
  });

  it('rejects a wrong or empty answer', () => {
    expect(isAnswerCorrect('', 'cat')).toBe(false);
    expect(isAnswerCorrect('   ', 'cat')).toBe(false);
    expect(isAnswerCorrect('dog', 'cat')).toBe(false);
    expect(isAnswerCorrect('ве', 'все/весь')).toBe(false);
  });
});

describe('multiple choice options', () => {
  it('offers the answer plus three others from the same set', () => {
    const cards = deck(6);
    const options = buildOptions(cards[0], cards, 'wordToTranslation', Math.random);
    expect(options).toHaveLength(4);
    expect(options).toContain('c0-tr');
    expect(new Set(options).size).toBe(4);
    for (const o of options) expect(cards.some((c) => c.translation === o)).toBe(true);
  });

  it('never offers a second option that reads as the right answer', () => {
    const cards = [card('a', 'cat', 'кіт'), card('b', 'tomcat', 'Кіт'), card('c', 'dog', 'пес')];
    const options = buildOptions(cards[0], cards, 'wordToTranslation', Math.random);
    expect(options.filter((o) => normalizeAnswer(o) === 'кіт')).toHaveLength(1);
    expect(options).toHaveLength(2);
  });

  it('answers with the word when the direction is reversed', () => {
    const cards = deck(4);
    expect(buildOptions(cards[1], cards, 'translationToWord', Math.random)).toContain('c1');
  });

  it('drops the choice step when the set has a single answer', () => {
    expect(sessionStages(DEFAULT_MEMORIZE_SETTINGS, [card('a')])).toEqual(['written']);
    expect(sessionStages({ ...DEFAULT_MEMORIZE_SETTINGS, written: false }, [card('a')])).toEqual(['written']);
    expect(sessionStages(DEFAULT_MEMORIZE_SETTINGS, deck(2))).toEqual(['choice', 'written']);
  });
});

describe('session order', () => {
  const cards = deck(5);
  const statuses = { c0: 'mastered', c1: 'learning', c3: 'learning' } as const;

  it('puts Studied first, then Remaining, and skips Mastered', () => {
    expect(sessionOrder(cards, statuses, false)).toEqual(['c1', 'c3', 'c2', 'c4']);
  });

  it('adds Mastered last when asked', () => {
    expect(sessionOrder(cards, statuses, true)).toEqual(['c1', 'c3', 'c2', 'c4', 'c0']);
  });
});

describe('a session', () => {
  const settings: MemorizeSettings = { ...DEFAULT_MEMORIZE_SETTINGS };

  it('asks the first 7 cards, multiple choice first', () => {
    const cards = deck(10);
    const s = startSession(cards.map((c) => c.id), settings, cards, seq(0.3));
    expect(s.round).toBe(1);
    expect(s.roundCardIds).toHaveLength(ROUND_SIZE);
    expect(s.queue.map((q) => q.cardId)).toEqual(cards.slice(0, 7).map((c) => c.id));
    expect(currentQuestion(s)?.stage).toBe('choice');
    expect(currentQuestion(s)?.options).toHaveLength(4);
  });

  it('right on choice → written next round → learned, and Mastered when flawless', () => {
    const cards = deck(2);
    let s = startSession(['c0', 'c1'], settings, cards);
    let r = answer(s, cards);
    expect(r.effect).toBeNull(); // one step done, not learned yet
    r = answer(r.state, cards);
    s = r.state;
    expect(s.phase).toBe('roundSummary');
    expect(stillLearningThisRound(s)).toEqual(['c0', 'c1']);
    s = nextRound(s, ctx(cards));
    expect(s.round).toBe(2);
    expect(currentQuestion(s)?.stage).toBe('written');
    r = answer(s, cards);
    expect(r.effect).toEqual({ cardId: 'c0', status: 'mastered' });
    expect(r.state.learnedThisRound).toEqual(['c0']);
    r = answer(r.state, cards);
    expect(r.state.phase).toBe('finished');
    expect(accuracy(r.state)).toBe(100);
    expect(learnedCount(r.state)).toBe(2);
    expect(sessionProgress(r.state)).toBe(1);
  });

  it('a wrong answer shows the verdict first, then marks Studied, drops a step and asks again 2–3 later', () => {
    const cards = deck(6);
    let s = startSession(cards.map((c) => c.id), settings, cards);
    // c0: right on choice in round 1 → written in round 2
    s = submitAnswer(s, 'nonsense', cards);
    expect(s.phase).toBe('feedback');
    expect(s.feedback?.correct).toBe(false);
    expect(s.answers).toBe(0); // nothing counted before Continue
    const r = continueSession(s, ctx(cards, seq(0.1))); // offset 2
    expect(r.effect).toEqual({ cardId: 'c0', status: 'learning' });
    expect(r.state.cards.c0).toEqual({ step: 0, mistakes: 1, learned: false });
    expect(r.state.queue.map((q) => q.cardId)).toEqual(['c1', 'c2', 'c0', 'c3', 'c4', 'c5']);
    const r3 = continueSession(s, ctx(cards, seq(0.9))); // offset 3
    expect(r3.state.queue.map((q) => q.cardId).indexOf('c0')).toBe(3);
  });

  it('drops a card back from written to choice when the typed answer is wrong', () => {
    const cards = deck(2);
    let s = startSession(['c0', 'c1'], settings, cards);
    s = answer(s, cards).state;
    s = answer(s, cards).state;
    s = nextRound(s, ctx(cards));
    const r = answer(s, cards, 'wrong');
    expect(r.state.cards.c0.step).toBe(0);
    expect(r.state.queue.find((q) => q.cardId === 'c0')?.stage).toBe('choice');
  });

  it('"I was right" counts a wrong verdict as right, with no mistake and no Studied mark', () => {
    const cards = deck(3);
    let s = startSession(['c0', 'c1', 'c2'], { ...settings, choice: false }, cards);
    s = submitAnswer(s, 'c0-tr.', cards); // a stray full stop
    expect(s.feedback?.correct).toBe(false);
    const r = continueSession(s, ctx(cards), true);
    expect(r.state.cards.c0).toEqual({ step: 1, mistakes: 0, learned: true });
    expect(r.effect).toEqual({ cardId: 'c0', status: 'mastered' });
    expect(r.state.correctAnswers).toBe(1);
  });

  it('a card learned after a slip stays Studied, and 2+ slips make it hard', () => {
    const cards = deck(1).concat(card('x'));
    let s = startSession(['c0'], { ...settings, choice: false }, cards);
    s = answer(s, cards, 'no').state;
    s = answer(s, cards, 'no').state;
    const r = answer(s, cards);
    expect(r.effect).toBeNull();
    expect(r.state.phase).toBe('finished');
    expect(hardCardIds(r.state)).toEqual(['c0']);
    expect(accuracy(r.state)).toBe(33);
  });

  it('later rounds take the next unlearned cards, still-learning ones first', () => {
    const cards = deck(9);
    let s = startSession(cards.map((c) => c.id), { ...settings, choice: false }, cards);
    // c0 wrong, retried and answered right; the rest right
    s = answer(s, cards, 'nope', seq(0.9)).state;
    while (s.phase === 'question') s = answer(s, cards).state;
    expect(s.phase).toBe('roundSummary');
    expect(learnedCount(s)).toBe(7);
    s = nextRound(s, ctx(cards));
    expect(s.roundCardIds).toEqual(['c7', 'c8']);
  });

  it('can only submit once per question', () => {
    const cards = deck(3);
    const s = submitAnswer(startSession(['c0'], settings, cards), 'x', cards);
    expect(submitAnswer(s, 'y', cards)).toBe(s);
  });
});

describe('saved sessions', () => {
  const cards = deck(4);

  it('restore what was saved, asking an unanswered verdict again', () => {
    const s = submitAnswer(startSession(['c0', 'c1'], DEFAULT_MEMORIZE_SETTINGS, cards), 'x', cards);
    const restored = restoreSession(JSON.parse(JSON.stringify(s)), cards);
    expect(restored?.phase).toBe('question');
    expect(restored?.feedback).toBeNull();
    expect(restored?.queue).toEqual(s.queue);
  });

  it('refuse a session that refers to a deleted card, or is damaged', () => {
    const s = startSession(['c0', 'c1'], DEFAULT_MEMORIZE_SETTINGS, cards);
    expect(restoreSession(s, cards.slice(1))).toBeNull();
    expect(restoreSession({ version: 2 }, cards)).toBeNull();
    expect(restoreSession('nope', cards)).toBeNull();
  });

  it('rebuild options that no longer hold the right answer after an edit', () => {
    const s = startSession(['c0'], DEFAULT_MEMORIZE_SETTINGS, cards);
    const edited = cards.map((c) => (c.id === 'c0' ? { ...c, translation: 'new answer' } : c));
    const restored = restoreSession(s, edited);
    expect(restored?.queue[0].options).toContain('new answer');
  });
});
