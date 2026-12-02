import { describe, expect, it } from 'vitest';

import {
  activeCard,
  canGoBack,
  initialStudyState,
  lastAnswer,
  roundStats,
  studyReducer,
  type StudyAction,
  type StudyState,
} from './studySession';
import type { CardStatuses } from './cardProgress';
import type { Flashcard } from './models';

const card = (id: string): Flashcard => ({ id, word: id, translation: `${id}-tr`, example: '' });
const cards = [card('a'), card('b'), card('c')];

const init = (statuses: CardStatuses = {}): StudyState => initialStudyState(cards, statuses);

const know: StudyAction = { type: 'ANSWER', outcome: 'known', previousStatus: null };
const dontKnow: StudyAction = { type: 'ANSWER', outcome: 'unknown', previousStatus: null };

const run = (s: StudyState, ...actions: StudyAction[]) =>
  actions.reduce((acc, a) => studyReducer(acc, a), s);

describe('opening a set', () => {
  it('starts a round of every card on the first one when nothing is saved', () => {
    const s = init();
    expect(s.currentCardIndex).toBe(0);
    expect(s.selectedFilter).toBe('all');
    expect(s.trackProgress).toBe(true);
    expect(s.activeRoundCardIDs).toEqual(['a', 'b', 'c']);
    expect(activeCard(s)?.id).toBe('a');
    expect(roundStats(s).answered).toBe(0);
  });

  it('carries on where it was left: saved cards count as answered', () => {
    const s = init({ a: 'mastered', c: 'learning' });
    expect(activeCard(s)?.id).toBe('b');
    expect(roundStats(s)).toMatchObject({ known: 1, learning: 1, answered: 2, position: 3 });
  });

  it('opens on the summary when every card is already sorted', () => {
    const s = init({ a: 'mastered', b: 'learning', c: 'mastered' });
    expect(s.isShowingRoundFinish).toBe(true);
  });
});

describe('answering (progress tracked)', () => {
  it('Know records known, keeps undo history and moves on', () => {
    const s = run(init(), know);
    expect(s.roundAnswers).toEqual({ a: 'known' });
    expect(lastAnswer(s)).toEqual({ cardId: 'a', previousAnswer: null, previousStatus: null });
    expect(activeCard(s)?.id).toBe('b');
  });

  it("Don't know records unknown and moves on", () => {
    const s = run(init(), dontKnow);
    expect(s.roundAnswers).toEqual({ a: 'unknown' });
    expect(activeCard(s)?.id).toBe('b');
  });

  it('skips cards already answered and ends the round on the last one', () => {
    const s = run(init({ b: 'mastered' }), know, dontKnow);
    expect(s.isShowingRoundFinish).toBe(true);
    expect(roundStats(s)).toMatchObject({ total: 3, known: 2, learning: 1, answered: 3, progress: 1 });
  });

  it('ignores answers while the summary is up', () => {
    const done = run(init(), know, know, know);
    expect(studyReducer(done, know)).toBe(done);
  });

  it('counts the round position as answered + 1', () => {
    expect(roundStats(run(init(), know)).position).toBe(2);
  });
});

describe('undo', () => {
  it('has nothing to undo at the start', () => {
    const s = init();
    expect(canGoBack(s)).toBe(false);
    expect(studyReducer(s, { type: 'UNDO' })).toBe(s);
  });

  it('takes the last answer back and shows that card again', () => {
    const s = run(init(), know, dontKnow, { type: 'UNDO' });
    expect(activeCard(s)?.id).toBe('b');
    expect(s.roundAnswers).toEqual({ a: 'known' });
    expect(roundStats(s).answered).toBe(1);
  });

  it('works from the summary', () => {
    const done = run(init(), know, know, dontKnow);
    const back = studyReducer(done, { type: 'UNDO' });
    expect(back.isShowingRoundFinish).toBe(false);
    expect(activeCard(back)?.id).toBe('c');
    expect(back.roundAnswers.c).toBeUndefined();
  });

  it('restores an earlier answer when a card was answered twice', () => {
    const s = run(init({ a: 'learning' }), { type: 'UNDO' });
    expect(s).toEqual(init({ a: 'learning' }));
    const again = run(
      { ...init(), roundAnswers: { a: 'unknown' } },
      { type: 'ANSWER', outcome: 'known', previousStatus: 'learning' },
    );
    expect(lastAnswer(again)).toEqual({ cardId: 'a', previousAnswer: 'unknown', previousStatus: 'learning' });
    expect(studyReducer(again, { type: 'UNDO' }).roundAnswers.a).toBe('unknown');
  });

  it('can be pressed back to the very first card', () => {
    const s = run(init(), know, know, { type: 'UNDO' }, { type: 'UNDO' });
    expect(activeCard(s)?.id).toBe('a');
    expect(roundStats(s).answered).toBe(0);
    expect(canGoBack(s)).toBe(false);
  });
});

describe('progress off: paging only', () => {
  const off = () => studyReducer(init(), { type: 'SET_TRACK_PROGRESS', value: false });

  it('answers move on but record nothing and never end the round', () => {
    const s = run(off(), know, dontKnow, know, know);
    expect(s.roundAnswers).toEqual({});
    expect(s.history).toEqual([]);
    expect(s.isShowingRoundFinish).toBe(false);
    expect(activeCard(s)?.id).toBe('c');
  });

  it('GO_NEXT / GO_PREV page and stop at either end', () => {
    const s = run(off(), { type: 'GO_NEXT' }, { type: 'GO_NEXT' });
    expect(activeCard(s)?.id).toBe('c');
    expect(roundStats(s).position).toBe(3);
    expect(studyReducer(s, { type: 'GO_NEXT' })).toBe(s);
    expect(canGoBack(s)).toBe(true);
    expect(activeCard(studyReducer(s, { type: 'GO_PREV' }))?.id).toBe('b');
  });

  it('turning progress back on resumes at the first unanswered card', () => {
    const answered = run(init(), know); // a known, now on b
    const paged = run(answered, { type: 'SET_TRACK_PROGRESS', value: false }, { type: 'GO_PREV' });
    expect(activeCard(paged)?.id).toBe('a');
    const on = studyReducer(paged, { type: 'SET_TRACK_PROGRESS', value: true });
    expect(activeCard(on)?.id).toBe('b');
  });
});

describe('rounds', () => {
  it('STUDY_CARDS makes a fresh round of just those cards, in set order', () => {
    const done = run(init(), dontKnow, know, dontKnow);
    const s = studyReducer(done, { type: 'STUDY_CARDS', cardIds: ['c', 'a'] });
    expect(s.activeRoundCardIDs).toEqual(['a', 'c']);
    expect(s.roundAnswers).toEqual({});
    expect(s.history).toEqual([]);
    expect(s.isShowingRoundFinish).toBe(false);
    expect(activeCard(s)?.id).toBe('a');
  });

  it('STUDY_CARDS with nothing to study changes nothing', () => {
    const s = init();
    expect(studyReducer(s, { type: 'STUDY_CARDS', cardIds: [] })).toBe(s);
  });

  it('RESTART starts a round of every card with no answers', () => {
    const r = run(init({ a: 'mastered' }), know, { type: 'RESTART' });
    expect(r.activeRoundCardIDs).toEqual(['a', 'b', 'c']);
    expect(r.roundAnswers).toEqual({});
    expect(r.currentCardIndex).toBe(0);
  });
});

describe('shuffle', () => {
  it('reorders the round but keeps every answer and the list order', () => {
    const s = run(init(), know);
    const reversed = () => 0; // Fisher–Yates with 0 rotates every pick to the front
    const sh = studyReducer(s, { type: 'SHUFFLE', random: reversed });
    expect(sh.activeRoundCardIDs).not.toEqual(s.activeRoundCardIDs);
    expect([...sh.activeRoundCardIDs].sort()).toEqual(['a', 'b', 'c']);
    expect(sh.roundAnswers).toEqual({ a: 'known' });
    expect(sh.cards.map((c) => c.id)).toEqual(['a', 'b', 'c']);
    expect(sh.roundAnswers[activeCard(sh)?.id ?? '']).toBeUndefined();
  });
});

describe('card edits', () => {
  it('ADD_CARD appends to the round, and reopens a finished one', () => {
    const done = run(init(), know, know, know);
    const s = studyReducer(done, { type: 'ADD_CARD', card: card('d') });
    expect(s.activeRoundCardIDs).toEqual(['a', 'b', 'c', 'd']);
    expect(s.isShowingRoundFinish).toBe(false);
    expect(activeCard(s)?.id).toBe('d');
  });

  it('SAVE_EDIT replaces a card', () => {
    const s = studyReducer(init(), { type: 'SAVE_EDIT', card: { ...card('b'), word: 'BEE' } });
    expect(s.cards.find((c) => c.id === 'b')?.word).toBe('BEE');
  });

  it('DELETE_CARD drops the card from the round, its answer and its undo entry', () => {
    const s = run(init(), know, know); // on c
    const d = studyReducer(s, { type: 'DELETE_CARD', cardId: 'b' });
    expect(d.cards.map((x) => x.id)).toEqual(['a', 'c']);
    expect(d.roundAnswers).toEqual({ a: 'known' });
    expect(d.history.map((r) => r.cardId)).toEqual(['a']);
    expect(activeCard(d)?.id).toBe('c');
  });

  it('deleting the last unanswered card finishes the round', () => {
    const s = run(init(), know, know); // on c
    expect(studyReducer(s, { type: 'DELETE_CARD', cardId: 'c' }).isShowingRoundFinish).toBe(true);
  });

  it('emptying a "learning cards" round falls back to every card', () => {
    const s = studyReducer(init(), { type: 'STUDY_CARDS', cardIds: ['b'] });
    const d = studyReducer(s, { type: 'DELETE_CARD', cardId: 'b' });
    expect(d.activeRoundCardIDs).toEqual(['a', 'c']);
    expect(activeCard(d)?.id).toBe('a');
  });
});
