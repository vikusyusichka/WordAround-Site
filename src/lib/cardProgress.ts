/* Saved progress for the cards of one set — pure helpers.

   Every card is in exactly one of three places, and the tabs under the study
   card are those places:

     Remaining — never answered (no entry here)
     Studied   — answered "Don't know": seen, not learned yet   → 'learning'
     Mastered  — answered "Know", or hearted by hand            → 'mastered'

   All is the three together. The full-screen card, the small card and
   Memorize all write here through one hook (useCardProgress), so a card sorted
   in one of them is sorted in all of them. */
import type { Flashcard } from '@/lib/models';

export type CardStatus = 'learning' | 'mastered';

/** cardId → status. A card with no entry is still to be answered. */
export type CardStatuses = Readonly<Record<string, CardStatus>>;

/** Changes to apply: a status, or `null` to forget the card's entry. */
export type StatusPatch = Readonly<Record<string, CardStatus | null>>;

export type CardFilter = 'all' | 'studied' | 'remaining' | 'mastered';

export const CARD_FILTERS: CardFilter[] = ['all', 'studied', 'remaining', 'mastered'];

export type AnswerOutcome = 'known' | 'unknown';

export const EMPTY_STATUSES: CardStatuses = Object.freeze({});

export const isCardStatus = (value: unknown): value is CardStatus =>
  value === 'learning' || value === 'mastered';

/** Know → Mastered, Don't know → Studied. */
export const statusForAnswer = (outcome: AnswerOutcome): CardStatus =>
  outcome === 'known' ? 'mastered' : 'learning';

export const applyStatusPatch = (statuses: CardStatuses, patch: StatusPatch): CardStatuses => {
  const next: Record<string, CardStatus> = { ...statuses };
  for (const [id, status] of Object.entries(patch)) {
    if (status === null) delete next[id];
    else next[id] = status;
  }
  return next;
};

/** Which tab a card belongs to (besides All). */
export const filterOf = (statuses: CardStatuses, cardId: string): Exclude<CardFilter, 'all'> => {
  const status = statuses[cardId];
  if (status === 'mastered') return 'mastered';
  if (status === 'learning') return 'studied';
  return 'remaining';
};

export type ProgressCounts = Record<CardFilter, number>;

/* Counted over the cards that exist, so an entry left behind by a deleted card
   never shows up as a phantom number. */
export const progressCounts = (cards: Flashcard[], statuses: CardStatuses): ProgressCounts => {
  const out: ProgressCounts = { all: cards.length, studied: 0, remaining: 0, mastered: 0 };
  for (const card of cards) out[filterOf(statuses, card.id)] += 1;
  return out;
};

export const cardsForFilter = (
  cards: Flashcard[],
  statuses: CardStatuses,
  filter: CardFilter,
): Flashcard[] => (filter === 'all' ? cards : cards.filter((c) => filterOf(statuses, c.id) === filter));

/** The hearted state flips Mastered ↔ Studied. Taking the heart back leaves the
    card among the ones being learned — it has been seen, it just is not known. */
export const toggledMastered = (statuses: CardStatuses, cardId: string): CardStatus =>
  statuses[cardId] === 'mastered' ? 'learning' : 'mastered';
