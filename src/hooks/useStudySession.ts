/* The study controller for one set — the small card on the set page and the
   full-screen card both drive this one object, so an answer given in either is
   the same answer.

   It joins two things: the round (pure reducer in studySession.ts — which card
   is showing, this round's answers, undo history) and the saved progress
   (useCardProgress — Studied / Mastered per card, in Firestore). Every answer
   updates both in the same click; undo restores both from one record.

   Card edits (add / edit / delete) are saved to the set document. Seeded once
   per mount — a refetch of the set must not restart the round. */
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';

import { progressScopeFor, useCardProgress } from '@/hooks/useCardProgress';
import { useUpdateSetCards } from '@/hooks/useSets';
import {
  cardsForFilter,
  progressCounts,
  statusForAnswer,
  toggledMastered,
  type AnswerOutcome,
  type CardFilter,
  type CardStatuses,
  type ProgressCounts,
} from '@/lib/cardProgress';
import { logActivity } from '@/lib/activity/activityStore';
import type { Flashcard, FlashcardSet } from '@/lib/models';
import type { CardChange } from '@/lib/setService';
import {
  activeCard,
  canGoBack,
  initialStudyState,
  lastAnswer,
  roundStats,
  studyReducer,
  type RoundStats,
  type StudyAction,
  type StudyState,
} from '@/lib/studySession';

export interface CardStudy {
  state: StudyState;
  statuses: CardStatuses;
  card: Flashcard | null;
  stats: RoundStats;
  counts: ProgressCounts;
  /** Cards in the selected tab. */
  listedCards: Flashcard[];
  canGoBack: boolean;
  /** Cards saved as Studied — what "Study learning cards again" studies. */
  learningCount: number;
  flip: () => void;
  answer: (outcome: AnswerOutcome) => void;
  /** Answering: undo the last answer. Paging: the previous card. */
  back: () => void;
  goNext: () => void;
  goPrev: () => void;
  shuffle: () => void;
  setTrackProgress: (value: boolean) => void;
  selectFilter: (filter: CardFilter) => void;
  toggleMastered: (cardId: string) => void;
  studyLearning: () => void;
  /** New round of every card AND this set's saved progress cleared. */
  restart: () => void;
  addCard: (card: Flashcard) => void;
  saveEdit: (card: Flashcard) => void;
  deleteCard: (cardId: string) => void;
}

export const useStudySession = (set: FlashcardSet): CardStudy => {
  const progress = useCardProgress(set.id, progressScopeFor(set));
  const { statuses, update } = progress;
  /* Seeded with the saved progress — the page waits for it before mounting. */
  const [state, dispatch] = useReducer(studyReducer, undefined, () =>
    initialStudyState(set.cards, progress.statuses),
  );
  const updateCards = useUpdateSetCards();

  /* Dispatch, and save the one change — not this screen's whole list, which
     would undo cards changed in another tab or on another device. */
  const persistCards = (action: StudyAction & { type: 'ADD_CARD' | 'SAVE_EDIT' | 'DELETE_CARD' }) => {
    /* Someone else's set can be studied, not edited: the screen offers no
       editing, and there would be nowhere to save it. */
    if (set.sharedFrom) return;
    dispatch(action);
    const change: CardChange =
      action.type === 'ADD_CARD'
        ? { type: 'add', card: action.card }
        : action.type === 'SAVE_EDIT'
          ? { type: 'edit', card: action.card }
          : { type: 'delete', cardId: action.cardId };
    updateCards.mutate({ setId: set.id, change });
  };

  const card = activeCard(state);

  /* A round answered to the end is one practice of the set, for the activity
     log. Its clock starts at the first answer given here — a round that opens
     already finished (every card answered on an earlier visit) is not one. */
  const roundStartedAtRef = useRef<number | null>(null);
  const loggedRoundRef = useRef<string[] | null>(null);
  useEffect(() => {
    if (!state.isShowingRoundFinish || !state.trackProgress) return;
    const startedAt = roundStartedAtRef.current;
    if (startedAt === null || loggedRoundRef.current === state.activeRoundCardIDs) return;
    loggedRoundRef.current = state.activeRoundCardIDs;
    roundStartedAtRef.current = null;
    const stats = roundStats(state);
    logActivity({
      kind: 'flashcards',
      refId: set.id,
      title: set.title,
      startedAt,
      correct: stats.known,
      total: stats.answered,
    });
  }, [state, set.id, set.title]);

  const answer = useCallback(
    (outcome: AnswerOutcome) => {
      if (!card || state.isShowingRoundFinish) return;
      roundStartedAtRef.current ??= Date.now();
      if (!state.trackProgress) {
        dispatch({ type: 'ANSWER', outcome, previousStatus: null });
        return;
      }
      dispatch({ type: 'ANSWER', outcome, previousStatus: statuses[card.id] ?? null });
      update({ [card.id]: statusForAnswer(outcome) });
    },
    [card, state.isShowingRoundFinish, state.trackProgress, statuses, update],
  );

  const back = useCallback(() => {
    if (!canGoBack(state)) return;
    if (!state.trackProgress) {
      dispatch({ type: 'GO_PREV' });
      return;
    }
    const record = lastAnswer(state);
    dispatch({ type: 'UNDO' });
    if (record) update({ [record.cardId]: record.previousStatus });
  }, [state, update]);

  const learningIds = useMemo(
    () => state.cards.filter((c) => statuses[c.id] === 'learning').map((c) => c.id),
    [state.cards, statuses],
  );

  return {
    state,
    statuses,
    card,
    stats: roundStats(state),
    counts: progressCounts(state.cards, statuses),
    listedCards: cardsForFilter(state.cards, statuses, state.selectedFilter),
    canGoBack: canGoBack(state),
    learningCount: learningIds.length,
    flip: () => dispatch({ type: 'FLIP' }),
    answer,
    back,
    goNext: () => dispatch({ type: 'GO_NEXT' }),
    goPrev: () => dispatch({ type: 'GO_PREV' }),
    shuffle: () => dispatch({ type: 'SHUFFLE' }),
    setTrackProgress: (value) => dispatch({ type: 'SET_TRACK_PROGRESS', value }),
    selectFilter: (filter) => dispatch({ type: 'SELECT_FILTER', filter }),
    toggleMastered: (cardId) => update({ [cardId]: toggledMastered(statuses, cardId) }),
    studyLearning: () => {
      if (learningIds.length > 0) dispatch({ type: 'STUDY_CARDS', cardIds: learningIds });
    },
    restart: () => {
      dispatch({ type: 'RESTART' });
      progress.reset();
    },
    addCard: (fc) => persistCards({ type: 'ADD_CARD', card: fc }),
    saveEdit: (fc) => persistCards({ type: 'SAVE_EDIT', card: fc }),
    deleteCard: (cardId) => {
      persistCards({ type: 'DELETE_CARD', cardId });
      update({ [cardId]: null });
    },
  };
};
