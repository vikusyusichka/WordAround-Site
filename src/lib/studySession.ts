/* Pure study-round reducer — web port of FlashcardSetDetailViewModel.swift,
   shared by the small card on the set page and the full-screen card.

   What a card IS (Studied / Mastered / still to answer) is saved progress and
   lives in useCardProgress, not here. This reducer keeps the ROUND: which
   cards are in it and in what order, which of them were answered this round,
   which card is showing, and an undo history. The answer actions carry the
   card's saved status from before, so undo can put it back.

   Card edits mutate `cards` (persisted by the caller). */
import type { Flashcard } from '@/lib/models';
import {
  type AnswerOutcome,
  type CardFilter,
  type CardStatus,
  type CardStatuses,
} from '@/lib/cardProgress';

export { CARD_FILTERS, type CardFilter } from '@/lib/cardProgress';

export interface AnswerRecord {
  cardId: string;
  /** This round's answer before this one, if the card had been answered. */
  previousAnswer: AnswerOutcome | null;
  /** The saved status before this answer — what undo restores. */
  previousStatus: CardStatus | null;
}

export interface StudyState {
  cards: Flashcard[];
  currentCardIndex: number;
  isShowingTranslation: boolean;
  /** On: the card is answered Know / Don't know and the answers are kept.
      Off: the card is only paged through. */
  trackProgress: boolean;
  selectedFilter: CardFilter;
  isShowingRoundFinish: boolean;
  activeRoundCardIDs: string[];
  /** Answers given in this round, by card. */
  roundAnswers: Readonly<Record<string, AnswerOutcome>>;
  /** Answers in the order given, newest last — for undo. */
  history: AnswerRecord[];
}

export type StudyAction =
  | { type: 'FLIP' }
  | { type: 'ANSWER'; outcome: AnswerOutcome; previousStatus: CardStatus | null }
  | { type: 'UNDO' }
  | { type: 'GO_NEXT' }
  | { type: 'GO_PREV' }
  | { type: 'SELECT_FILTER'; filter: CardFilter }
  | { type: 'SHUFFLE'; random?: () => number }
  | { type: 'STUDY_CARDS'; cardIds: string[] }
  | { type: 'RESTART' }
  | { type: 'SET_TRACK_PROGRESS'; value: boolean }
  | { type: 'ADD_CARD'; card: Flashcard }
  | { type: 'SAVE_EDIT'; card: Flashcard }
  | { type: 'DELETE_CARD'; cardId: string };

const answerForStatus = (status: CardStatus | undefined): AnswerOutcome | null =>
  status === 'mastered' ? 'known' : status === 'learning' ? 'unknown' : null;

/** The first card of the round still to be answered, searching forward from
    `from` and wrapping round; -1 when every card has an answer. */
const nextUnanswered = (
  round: string[],
  answers: Readonly<Record<string, AnswerOutcome>>,
  from: number,
): number => {
  for (let step = 0; step < round.length; step++) {
    const i = (from + step) % round.length;
    if (!answers[round[i]]) return i;
  }
  return -1;
};

/* A set opens on a round of every card, with the saved progress already in it:
   cards sorted last time count as answered, and the card showing is the first
   one that is not. So coming back to a set carries on where it was left, and a
   set that is fully sorted opens on its summary. */
export const initialStudyState = (
  cards: Flashcard[],
  statuses: CardStatuses = {},
): StudyState => {
  const round = cards.map((c) => c.id);
  const roundAnswers: Record<string, AnswerOutcome> = {};
  for (const id of round) {
    const answer = answerForStatus(statuses[id]);
    if (answer) roundAnswers[id] = answer;
  }
  const first = nextUnanswered(round, roundAnswers, 0);
  return {
    cards,
    currentCardIndex: Math.max(first, 0),
    isShowingTranslation: false,
    trackProgress: true,
    selectedFilter: 'all',
    isShowingRoundFinish: round.length > 0 && first === -1,
    activeRoundCardIDs: round,
    roundAnswers,
    history: [],
  };
};

// MARK: - Selectors

export const roundCards = (s: StudyState): Flashcard[] =>
  s.activeRoundCardIDs
    .map((id) => s.cards.find((c) => c.id === id))
    .filter((c): c is Flashcard => Boolean(c));

export const activeCard = (s: StudyState): Flashcard | null => {
  const rc = roundCards(s);
  if (rc.length === 0) return null;
  return rc[Math.min(s.currentCardIndex, rc.length - 1)];
};

export interface RoundStats {
  total: number;
  known: number;
  learning: number;
  answered: number;
  /** 1-based number for the "3 / 10" counter. */
  position: number;
  progress: number;
}

export const roundStats = (s: StudyState): RoundStats => {
  const rc = roundCards(s);
  const total = rc.length;
  let known = 0;
  let learning = 0;
  for (const card of rc) {
    const answer = s.roundAnswers[card.id];
    if (answer === 'known') known += 1;
    else if (answer === 'unknown') learning += 1;
  }
  const answered = known + learning;
  /* Answering, the counter is how far through the round you are. Paging, it is
     where you are — the arrows move without answering. */
  const position = s.trackProgress
    ? Math.min(answered + 1, Math.max(total, 1))
    : Math.min(s.currentCardIndex, Math.max(total - 1, 0)) + 1;
  return { total, known, learning, answered, position, progress: total > 0 ? answered / total : 0 };
};

/** Answering: an answer to take back. Paging: a card before this one. */
export const canGoBack = (s: StudyState): boolean =>
  s.trackProgress ? s.history.length > 0 : roundCards(s).length > 0 && s.currentCardIndex > 0;

/** The answer `UNDO` would take back. */
export const lastAnswer = (s: StudyState): AnswerRecord | null =>
  s.history.length > 0 ? s.history[s.history.length - 1] : null;

// MARK: - Reducer

const shuffled = <T>(items: T[], random: () => number): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const freshRound = (s: StudyState, round: string[]): StudyState => ({
  ...s,
  activeRoundCardIDs: round,
  roundAnswers: {},
  history: [],
  currentCardIndex: 0,
  isShowingTranslation: false,
  isShowingRoundFinish: false,
});

export const studyReducer = (s: StudyState, action: StudyAction): StudyState => {
  switch (action.type) {
    case 'FLIP':
      return { ...s, isShowingTranslation: !s.isShowingTranslation };

    case 'ANSWER': {
      const card = activeCard(s);
      if (!card || s.isShowingRoundFinish) return s;
      const rc = roundCards(s);
      const index = Math.min(s.currentCardIndex, rc.length - 1);

      /* Progress off: the answer is not kept, it only moves on (and stops at
         the last card — without answers there is no end to reach). */
      if (!s.trackProgress) {
        if (index >= rc.length - 1) return { ...s, isShowingTranslation: false };
        return { ...s, currentCardIndex: index + 1, isShowingTranslation: false };
      }

      const roundAnswers = { ...s.roundAnswers, [card.id]: action.outcome };
      const record: AnswerRecord = {
        cardId: card.id,
        previousAnswer: s.roundAnswers[card.id] ?? null,
        previousStatus: action.previousStatus,
      };
      const ids = rc.map((c) => c.id);
      const next = nextUnanswered(ids, roundAnswers, index + 1);
      return {
        ...s,
        roundAnswers,
        history: [...s.history, record],
        isShowingTranslation: false,
        currentCardIndex: next === -1 ? index : next,
        isShowingRoundFinish: next === -1,
      };
    }

    /* Takes the newest answer back and shows that card again. The caller puts
       the card's saved status back from the same record. */
    case 'UNDO': {
      const record = lastAnswer(s);
      if (!record) return s;
      const roundAnswers = { ...s.roundAnswers };
      if (record.previousAnswer) roundAnswers[record.cardId] = record.previousAnswer;
      else delete roundAnswers[record.cardId];
      const index = roundCards(s).findIndex((c) => c.id === record.cardId);
      return {
        ...s,
        roundAnswers,
        history: s.history.slice(0, -1),
        currentCardIndex: index === -1 ? s.currentCardIndex : index,
        isShowingTranslation: false,
        isShowingRoundFinish: false,
      };
    }

    /* GO_NEXT / GO_PREV only page through the round — the arrows under the
       small card while progress is off. Nothing is recorded. */
    case 'GO_NEXT': {
      const rc = roundCards(s);
      if (s.currentCardIndex >= rc.length - 1) return s;
      return { ...s, currentCardIndex: s.currentCardIndex + 1, isShowingTranslation: false };
    }

    case 'GO_PREV':
      if (s.currentCardIndex <= 0) return s;
      return { ...s, currentCardIndex: s.currentCardIndex - 1, isShowingTranslation: false };

    case 'SELECT_FILTER':
      return { ...s, selectedFilter: action.filter };

    /* Reorders the round only. It used to wipe every answer as well, which with
       progress now saved would have cost the learner their whole set. The list
       below keeps the set's own order — `cards` is also what gets saved when a
       card is edited, and a shuffle must not be saved as the set's order. */
    case 'SHUFFLE': {
      const round = shuffled(s.activeRoundCardIDs, action.random ?? Math.random);
      const index = s.trackProgress ? nextUnanswered(round, s.roundAnswers, 0) : 0;
      return {
        ...s,
        activeRoundCardIDs: round,
        currentCardIndex: Math.max(index, 0),
        isShowingTranslation: false,
      };
    }

    /* A round of just these cards — "Study learning cards again". Their saved
       status stays as it is until they are answered. */
    case 'STUDY_CARDS': {
      const wanted = new Set(action.cardIds);
      const round = s.cards.filter((c) => wanted.has(c.id)).map((c) => c.id);
      if (round.length === 0) return s;
      return freshRound(s, round);
    }

    /* A new round of every card. The caller clears the saved progress. */
    case 'RESTART':
      return freshRound(
        s,
        s.cards.map((c) => c.id),
      );

    case 'SET_TRACK_PROGRESS': {
      if (action.value === s.trackProgress) return s;
      if (!action.value) return { ...s, trackProgress: false, isShowingRoundFinish: false };
      /* Back on: carry on from the first card of the round still to answer. */
      const ids = roundCards(s).map((c) => c.id);
      const next = nextUnanswered(ids, s.roundAnswers, s.currentCardIndex);
      return {
        ...s,
        trackProgress: true,
        currentCardIndex: next === -1 ? s.currentCardIndex : next,
        isShowingRoundFinish: ids.length > 0 && next === -1,
        isShowingTranslation: false,
      };
    }

    case 'ADD_CARD': {
      const cards = [...s.cards, action.card];
      const round = [...s.activeRoundCardIDs, action.card.id];
      return {
        ...s,
        cards,
        activeRoundCardIDs: round,
        /* A new card is a card still to answer, so a finished round is not
           finished any more: show it. */
        currentCardIndex: s.isShowingRoundFinish || s.cards.length === 0 ? round.length - 1 : s.currentCardIndex,
        isShowingRoundFinish: false,
      };
    }

    case 'SAVE_EDIT':
      return {
        ...s,
        cards: s.cards.map((c) => (c.id === action.card.id ? action.card : c)),
      };

    case 'DELETE_CARD': {
      const { cardId } = action;
      const cards = s.cards.filter((c) => c.id !== cardId);
      const round = s.activeRoundCardIDs.filter((id) => id !== cardId && cards.some((c) => c.id === id));
      const roundAnswers = { ...s.roundAnswers };
      delete roundAnswers[cardId];
      const history = s.history.filter((r) => r.cardId !== cardId);
      /* The last card of a "learning cards" round is gone: fall back to a
         round of everything rather than an empty card slot. */
      if (round.length === 0 && cards.length > 0) {
        return freshRound({ ...s, cards }, cards.map((c) => c.id));
      }
      const clamped = Math.min(s.currentCardIndex, Math.max(round.length - 1, 0));
      const next = s.trackProgress ? nextUnanswered(round, roundAnswers, clamped) : clamped;
      return {
        ...s,
        cards,
        activeRoundCardIDs: round,
        roundAnswers,
        history,
        currentCardIndex: next === -1 ? clamped : next,
        isShowingRoundFinish: s.trackProgress && round.length > 0 && next === -1,
        isShowingTranslation: false,
      };
    }

    default:
      return s;
  }
};
