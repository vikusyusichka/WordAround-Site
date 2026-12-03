/* Memorize — a guided learning session for one set, in the spirit of a
   "learn" mode: every card climbs two steps, picking the answer out of four and
   then typing it, and is learned once it has climbed both.

   Shape of a session:
   - Cards come in ROUNDS of up to 7. Each card in a round is asked once at its
     current step. A wrong answer drops it back a step and asks it again two or
     three questions later in the same round.
   - A round ends when its questions run out → a summary → the next round takes
     the first 7 cards not learned yet (the ones still being learned come first,
     because the order is kept).
   - The session ends when every card is learned.

   All pure: randomness comes in as `random`, so a test can pin it. The hook
   (useMemorize) holds the state, saves it, and writes progress. */
import type { Flashcard } from '@/lib/models';
import type { CardStatuses } from '@/lib/cardProgress';

export const ROUND_SIZE = 7;
export const MAX_OPTIONS = 4;
/** Two or more mistakes in a session and a card counts as hard. */
export const HARD_WORD_MISTAKES = 2;

export type MemorizeStage = 'choice' | 'written';
export type MemorizeDirection = 'wordToTranslation' | 'translationToWord';

export interface MemorizeSettings {
  /** What is shown, and what is answered. */
  direction: MemorizeDirection;
  choice: boolean;
  written: boolean;
  includeMastered: boolean;
  /** Read the prompt aloud as each question appears. */
  sound: boolean;
}

export const DEFAULT_MEMORIZE_SETTINGS: MemorizeSettings = {
  direction: 'wordToTranslation',
  choice: true,
  written: true,
  includeMastered: false,
  sound: false,
};

export interface MemorizeCardState {
  /** Index into the session's `stages`; equal to its length once learned. */
  step: number;
  mistakes: number;
  learned: boolean;
}

export interface MemorizeQuestion {
  cardId: string;
  stage: MemorizeStage;
  /** Multiple choice only, in display order. */
  options: string[];
}

export interface MemorizeFeedback {
  question: MemorizeQuestion;
  given: string;
  correct: boolean;
}

export type MemorizePhase = 'question' | 'feedback' | 'roundSummary' | 'finished';

export interface MemorizeState {
  version: 1;
  direction: MemorizeDirection;
  stages: MemorizeStage[];
  /** Session cards in study order. */
  order: string[];
  cards: Record<string, MemorizeCardState>;
  round: number;
  roundCardIds: string[];
  /** This round's questions still to ask; the head is the one on screen. */
  queue: MemorizeQuestion[];
  phase: MemorizePhase;
  feedback: MemorizeFeedback | null;
  learnedThisRound: string[];
  answers: number;
  correctAnswers: number;
}

/** What an answer did to a card's saved progress, for the hook to write. */
export type ProgressEffect = { cardId: string; status: 'learning' | 'mastered' } | null;

// MARK: - Answers

/** Lower-case, accents and other marks dropped, spaces and apostrophes
    evened out. "Café " and "cafe" are the same answer. */
export const normalizeAnswer = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** "все/весь", "go, went" — each piece is an acceptable answer on its own. */
export const answerVariants = (expected: string): string[] => {
  const whole = normalizeAnswer(expected);
  const parts = expected
    .split(/[/,]/)
    .map(normalizeAnswer)
    .filter((p) => p.length > 0);
  return [...new Set([whole, ...parts])].filter((v) => v.length > 0);
};

export const isAnswerCorrect = (given: string, expected: string): boolean => {
  const answer = normalizeAnswer(given);
  if (!answer) return false;
  return answerVariants(expected).includes(answer);
};

// MARK: - Card text

export const promptOf = (card: Flashcard, direction: MemorizeDirection): string =>
  direction === 'wordToTranslation' ? card.word : card.translation;

export const answerOf = (card: Flashcard, direction: MemorizeDirection): string =>
  direction === 'wordToTranslation' ? card.translation : card.word;

/** Language of the side shown, for reading it aloud (the set page uses the same pair). */
export const promptLang = (direction: MemorizeDirection): string =>
  direction === 'wordToTranslation' ? 'en-US' : 'uk-UA';

export const shuffled = <T>(items: T[], random: () => number): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** The right answer and up to three others from the same set. Wrong options
    that would read as the right one (same text once normalised) are left
    out, so a set with a repeated translation never offers two correct picks. */
export const buildOptions = (
  card: Flashcard,
  allCards: Flashcard[],
  direction: MemorizeDirection,
  random: () => number,
): string[] => {
  const correct = answerOf(card, direction);
  const seen = new Set([normalizeAnswer(correct)]);
  const pool: string[] = [];
  for (const other of allCards) {
    if (other.id === card.id) continue;
    const text = answerOf(other, direction).trim();
    const key = normalizeAnswer(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    pool.push(text);
  }
  const distractors = shuffled(pool, random).slice(0, MAX_OPTIONS - 1);
  return shuffled([correct, ...distractors], random);
};

/** How many different answers the set has — multiple choice needs two. */
const distinctAnswers = (cards: Flashcard[], direction: MemorizeDirection): number =>
  new Set(cards.map((c) => normalizeAnswer(answerOf(c, direction))).filter(Boolean)).size;

// MARK: - Session building

export const sessionStages = (
  settings: MemorizeSettings,
  allCards: Flashcard[],
): MemorizeStage[] => {
  const stages: MemorizeStage[] = [];
  if (settings.choice && distinctAnswers(allCards, settings.direction) >= 2) stages.push('choice');
  if (settings.written) stages.push('written');
  /* Choice was the only step and the set cannot support it: type instead. */
  return stages.length > 0 ? stages : ['written'];
};

/** Studied cards first, then the ones never answered, then (if wanted) the
    mastered ones — each group in the set's own order. */
export const sessionOrder = (
  cards: Flashcard[],
  statuses: CardStatuses,
  includeMastered: boolean,
): string[] => {
  const learning = cards.filter((c) => statuses[c.id] === 'learning');
  const fresh = cards.filter((c) => !statuses[c.id]);
  const mastered = includeMastered ? cards.filter((c) => statuses[c.id] === 'mastered') : [];
  return [...learning, ...fresh, ...mastered].map((c) => c.id);
};

interface Context {
  allCards: Flashcard[];
  random: () => number;
}

const cardById = (allCards: Flashcard[], id: string): Flashcard | undefined =>
  allCards.find((c) => c.id === id);

const questionFor = (
  state: Pick<MemorizeState, 'stages' | 'direction' | 'cards'>,
  cardId: string,
  ctx: Context,
): MemorizeQuestion | null => {
  const card = cardById(ctx.allCards, cardId);
  const entry = state.cards[cardId];
  if (!card || !entry || entry.learned) return null;
  const stage = state.stages[Math.min(entry.step, state.stages.length - 1)];
  return {
    cardId,
    stage,
    options: stage === 'choice' ? buildOptions(card, ctx.allCards, state.direction, ctx.random) : [],
  };
};

const startRound = (state: MemorizeState, round: number, ctx: Context): MemorizeState => {
  const roundCardIds = state.order.filter((id) => !state.cards[id]?.learned).slice(0, ROUND_SIZE);
  const queue = roundCardIds
    .map((id) => questionFor(state, id, ctx))
    .filter((q): q is MemorizeQuestion => q !== null);
  if (queue.length === 0) return { ...state, phase: 'finished', queue: [], feedback: null };
  return {
    ...state,
    round,
    roundCardIds,
    queue,
    phase: 'question',
    feedback: null,
    learnedThisRound: [],
  };
};

/** A new session over `order` (card ids, in study order). */
export const startSession = (
  order: string[],
  settings: MemorizeSettings,
  allCards: Flashcard[],
  random: () => number = Math.random,
): MemorizeState => {
  const known = order.filter((id) => allCards.some((c) => c.id === id));
  const cards: Record<string, MemorizeCardState> = {};
  for (const id of known) cards[id] = { step: 0, mistakes: 0, learned: false };
  const base: MemorizeState = {
    version: 1,
    direction: settings.direction,
    stages: sessionStages(settings, allCards),
    order: known,
    cards,
    round: 0,
    roundCardIds: [],
    queue: [],
    phase: 'finished',
    feedback: null,
    learnedThisRound: [],
    answers: 0,
    correctAnswers: 0,
  };
  return startRound(base, 1, { allCards, random });
};

// MARK: - Playing

export const currentQuestion = (state: MemorizeState): MemorizeQuestion | null =>
  state.phase === 'question' || state.phase === 'feedback' ? (state.queue[0] ?? null) : null;

/** Checks an answer and shows the verdict. Nothing is counted yet: a wrong
    answer may still be overruled ("I was right") before the learner moves on. */
export const submitAnswer = (
  state: MemorizeState,
  given: string,
  allCards: Flashcard[],
): MemorizeState => {
  const question = currentQuestion(state);
  if (state.phase !== 'question' || !question) return state;
  const card = cardById(allCards, question.cardId);
  if (!card) return state;
  const expected = answerOf(card, state.direction);
  const correct =
    question.stage === 'choice'
      ? normalizeAnswer(given) === normalizeAnswer(expected)
      : isAnswerCorrect(given, expected);
  return { ...state, phase: 'feedback', feedback: { question, given, correct } };
};

/** Where a card answered wrong is asked again: two or three questions on. */
export const retryOffset = (random: () => number): number => (random() < 0.5 ? 2 : 3);

/** Moves on from the verdict, counting it — or counting it as right when the
    learner overrules a wrong verdict. Returns the progress write it implies. */
export const continueSession = (
  state: MemorizeState,
  ctx: Context,
  overrule = false,
): { state: MemorizeState; effect: ProgressEffect } => {
  const fb = state.feedback;
  if (state.phase !== 'feedback' || !fb) return { state, effect: null };
  const correct = fb.correct || overrule;
  const id = fb.question.cardId;
  const entry = state.cards[id];
  if (!entry) return { state, effect: null };

  const rest = state.queue.slice(1);
  let next: MemorizeState;
  let effect: ProgressEffect = null;

  if (correct) {
    const step = entry.step + 1;
    const learned = step >= state.stages.length;
    next = {
      ...state,
      cards: { ...state.cards, [id]: { ...entry, step, learned } },
      queue: rest,
      learnedThisRound: learned ? [...state.learnedThisRound, id] : state.learnedThisRound,
      answers: state.answers + 1,
      correctAnswers: state.correctAnswers + 1,
    };
    /* Learned without a single slip in this session → Mastered. A card learned
       after a mistake keeps the Studied mark the mistake gave it. */
    if (learned && entry.mistakes === 0) effect = { cardId: id, status: 'mastered' };
  } else {
    const updated = { ...entry, step: Math.max(entry.step - 1, 0), mistakes: entry.mistakes + 1 };
    const withCard = { ...state, cards: { ...state.cards, [id]: updated } };
    const retry = questionFor(withCard, id, ctx);
    const queue = [...rest];
    if (retry) queue.splice(Math.min(retryOffset(ctx.random), queue.length), 0, retry);
    next = { ...withCard, queue, answers: state.answers + 1 };
    effect = { cardId: id, status: 'learning' };
  }

  next = { ...next, feedback: null, phase: 'question' };
  if (next.queue.length === 0) {
    const allLearned = next.order.every((cid) => next.cards[cid]?.learned);
    next = { ...next, phase: allLearned ? 'finished' : 'roundSummary' };
  }
  return { state: next, effect };
};

export const nextRound = (state: MemorizeState, ctx: Context): MemorizeState =>
  state.phase === 'roundSummary' ? startRound(state, state.round + 1, ctx) : state;

// MARK: - Read-outs

export const learnedCount = (state: MemorizeState): number =>
  state.order.filter((id) => state.cards[id]?.learned).length;

/** Share of the climb done: every card has `stages.length` steps to take. */
export const sessionProgress = (state: MemorizeState): number => {
  const total = state.order.length * state.stages.length;
  if (total === 0) return 0;
  const done = state.order.reduce(
    (sum, id) => sum + Math.min(state.cards[id]?.step ?? 0, state.stages.length),
    0,
  );
  return done / total;
};

export const accuracy = (state: MemorizeState): number =>
  state.answers === 0 ? 0 : Math.round((state.correctAnswers / state.answers) * 100);

export const hardCardIds = (state: MemorizeState): string[] =>
  state.order.filter((id) => (state.cards[id]?.mistakes ?? 0) >= HARD_WORD_MISTAKES);

/** Round cards not learned by the end of the round. */
export const stillLearningThisRound = (state: MemorizeState): string[] =>
  state.roundCardIds.filter((id) => !state.cards[id]?.learned);

// MARK: - Saved sessions

const isStage = (v: unknown): v is MemorizeStage => v === 'choice' || v === 'written';
const PHASES: MemorizePhase[] = ['question', 'feedback', 'roundSummary', 'finished'];

/** Reads back a saved session, or null if it is damaged, from another version,
    or refers to a card the set no longer has. */
export const restoreSession = (
  raw: unknown,
  allCards: Flashcard[],
  random: () => number = Math.random,
): MemorizeState | null => {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<MemorizeState>;
  if (s.version !== 1) return null;
  if (s.direction !== 'wordToTranslation' && s.direction !== 'translationToWord') return null;
  if (!Array.isArray(s.stages) || s.stages.length === 0 || !s.stages.every(isStage)) return null;
  if (!Array.isArray(s.order) || !s.cards || typeof s.cards !== 'object') return null;
  if (!Array.isArray(s.queue) || !Array.isArray(s.roundCardIds)) return null;
  if (!s.phase || !PHASES.includes(s.phase)) return null;
  const ids = new Set(allCards.map((c) => c.id));
  const referenced = [...s.order, ...s.roundCardIds, ...s.queue.map((q) => q?.cardId)];
  if (!referenced.every((id) => typeof id === 'string' && ids.has(id))) return null;
  if (!s.order.every((id) => s.cards?.[id] && typeof s.cards[id].step === 'number')) return null;
  /* The verdict on screen is not restored — the question is asked again. */
  const phase = s.phase === 'feedback' ? 'question' : s.phase;
  if (phase === 'question' && s.queue.length === 0) return null;
  const direction = s.direction;
  /* A card edited since the session was saved: its old options may not hold
     the right answer any more, which would make the question unanswerable. */
  const queue = s.queue.map((q): MemorizeQuestion => {
    const card = cardById(allCards, q.cardId) as Flashcard;
    const stage = isStage(q.stage) ? q.stage : 'written';
    const options = Array.isArray(q.options) ? q.options.filter((o) => typeof o === 'string') : [];
    if (stage !== 'choice') return { cardId: q.cardId, stage, options: [] };
    const correct = normalizeAnswer(answerOf(card, direction));
    return options.some((o) => normalizeAnswer(o) === correct)
      ? { cardId: q.cardId, stage, options }
      : { cardId: q.cardId, stage, options: buildOptions(card, allCards, direction, random) };
  });
  return {
    version: 1,
    direction,
    stages: s.stages,
    order: s.order,
    cards: s.cards,
    round: typeof s.round === 'number' ? s.round : 1,
    roundCardIds: s.roundCardIds,
    queue,
    phase,
    feedback: null,
    learnedThisRound: Array.isArray(s.learnedThisRound) ? s.learnedThisRound : [],
    answers: typeof s.answers === 'number' ? s.answers : 0,
    correctAnswers: typeof s.correctAnswers === 'number' ? s.correctAnswers : 0,
  };
};
