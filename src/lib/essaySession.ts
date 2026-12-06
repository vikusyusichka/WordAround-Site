/* Pure reducer for the Essays practice screen — no I/O, timing lives in the
   hook. Web port of EssayPracticeViewModel.swift covering topic generation
   (4C1) + AI hints + local scoring based on LanguageTool grammar issues (4C2). */
import { scoreEssay } from '@/lib/essayScoring';
import type { EssayTaskCheck } from '@/lib/essayTaskCheck';
import {
  DEFAULT_DIFFICULTY,
  DEFAULT_LANGUAGE,
  computeWordCount,
  evaluateValidation,
  type EssayDifficulty,
  type EssayGeneratedHint,
  type EssayScore,
  type EssayTopicMode,
  type EssayValidation,
  type GeneratedEssayTask,
  type GrammarIssue,
  type GrammarLanguage,
} from '@/lib/essayTypes';

/** How many recent titles to remember for suggested-topic dedup — matches iOS. */
const AVOID_HISTORY_CAP = 12;

export interface EssayState {
  topicMode: EssayTopicMode;
  customTopicText: string;
  task: GeneratedEssayTask | null;
  isGenerating: boolean;
  generationError: string | null;
  essayText: string;
  wordCount: number;
  validation: EssayValidation;
  selectedLanguage: GrammarLanguage;
  selectedDifficulty: EssayDifficulty;
  /** Rolling window of the last N generated titles (most recent last). */
  usedTaskTitles: string[];

  /* 4C2 — AI hints */
  hints: EssayGeneratedHint[];
  /** Tracked separately so scoreEssay's independence sub-score sees the count
      even if the UI list is filtered/cleared later. */
  hintsUsedCount: number;
  isRequestingHint: boolean;
  hintError: string | null;

  /* 4C2 — grammar check + score */
  grammarIssues: GrammarIssue[];
  score: EssayScore | null;
  /** Which parts of the task the essay does (AI), from the same check. */
  taskCheck: EssayTaskCheck | null;
  isChecking: boolean;
  checkError: string | null;

  /* 4C3 — helper toolbar usage (feeds the independence sub-score). */
  usedTranslations: number;
  usedSynonyms: number;

  /** Words picked from the learner's flashcard sets to use in the essay
      (iOS selectedEssaySetHints). Kept across new topics, as on iOS. */
  setHints: EssaySetHint[];
  /** Word count already sent to the daily writing stats, so a re-check only
      adds the new words (iOS lastRecordedWordCount). */
  lastRecordedWordCount: number;
}

/** A card chosen from a flashcard set as a word to use (iOS EssaySetHintItem). */
export interface EssaySetHint {
  id: string;
  word: string;
  translation: string;
  example?: string;
}

export type EssayAction =
  | { type: 'SET_TOPIC_MODE'; mode: EssayTopicMode }
  | { type: 'SET_CUSTOM_TOPIC'; text: string }
  | { type: 'SET_LANGUAGE'; language: GrammarLanguage }
  | { type: 'SET_DIFFICULTY'; difficulty: EssayDifficulty }
  | { type: 'SET_ESSAY_TEXT'; text: string }
  | { type: 'GENERATION_START' }
  | { type: 'GENERATION_SUCCESS'; task: GeneratedEssayTask }
  | { type: 'GENERATION_FAIL'; error: string }
  | { type: 'RESET_ESSAY' }
  /* 4C2 */
  | { type: 'HINT_START' }
  | { type: 'HINT_SUCCESS'; hint: EssayGeneratedHint }
  | { type: 'HINT_FAIL'; error: string }
  | { type: 'CHECK_START' }
  | {
      type: 'CHECK_SUCCESS';
      issues: GrammarIssue[];
      score: EssayScore;
      taskCheck?: EssayTaskCheck | null;
      recordedWordCount?: number;
    }
  | { type: 'CHECK_FAIL'; error: string }
  | { type: 'CLEAR_FEEDBACK' }
  /* 4C3 */
  | { type: 'RECORD_TRANSLATION' }
  | { type: 'RECORD_SYNONYM' }
  | { type: 'TOGGLE_SET_HINT'; hint: EssaySetHint }
  | { type: 'REMOVE_SET_HINT'; id: string };

export const initialEssayState = (): EssayState => ({
  topicMode: 'suggested',
  customTopicText: '',
  task: null,
  isGenerating: false,
  generationError: null,
  essayText: '',
  wordCount: 0,
  validation: 'empty',
  selectedLanguage: DEFAULT_LANGUAGE,
  selectedDifficulty: DEFAULT_DIFFICULTY,
  usedTaskTitles: [],

  hints: [],
  hintsUsedCount: 0,
  isRequestingHint: false,
  hintError: null,

  grammarIssues: [],
  score: null,
  taskCheck: null,
  isChecking: false,
  checkError: null,

  setHints: [],
  lastRecordedWordCount: 0,
  usedTranslations: 0,
  usedSynonyms: 0,
});

/** Wipe every feedback-related field. Called on essay text change, new topic,
    or explicit reset — old score is stale as soon as the input changes. */
const clearedFeedback = (): Pick<
  EssayState,
  'grammarIssues' | 'score' | 'taskCheck' | 'checkError'
> => ({
  grammarIssues: [],
  score: null,
  taskCheck: null,
  checkError: null,
});

/** Wipe every hint-related field. Called on new topic. */
const clearedHints = (): Pick<EssayState, 'hints' | 'hintsUsedCount' | 'hintError'> => ({
  hints: [],
  hintsUsedCount: 0,
  hintError: null,
});

/** Wipe helper-toolbar usage counters. Called on new topic. */
const clearedAssistance = (): Pick<EssayState, 'usedTranslations' | 'usedSynonyms'> => ({
  usedTranslations: 0,
  usedSynonyms: 0,
});

/** Recompute the score from the current state IF one already exists. Called
    whenever a usage counter changes (hint / translation / synonym) since the
    independence sub-score depends on all three. Returns the prior score
    unchanged when there's nothing to re-score. */
const rescore = (s: EssayState, overrides: Partial<Pick<EssayState,
  'hintsUsedCount' | 'usedTranslations' | 'usedSynonyms'>> = {}): EssayScore | null => {
  if (!s.score || !s.task) return s.score;
  return scoreEssay({
    text: s.essayText,
    topic: s.task.title,
    wordLimitMin: s.task.wordLimitMin,
    wordLimitMax: s.task.wordLimitMax,
    grammarIssues: s.grammarIssues,
    usedHints: overrides.hintsUsedCount ?? s.hintsUsedCount,
    usedTranslations: overrides.usedTranslations ?? s.usedTranslations,
    usedSynonyms: overrides.usedSynonyms ?? s.usedSynonyms,
    difficulty: s.selectedDifficulty,
    taskPoints: s.taskCheck?.status === 'checked' ? s.taskCheck.points : undefined,
  });
};

/* MARK: - Reducer */

export const essayReducer = (s: EssayState, action: EssayAction): EssayState => {
  switch (action.type) {
    case 'SET_TOPIC_MODE':
      if (action.mode === s.topicMode) return s;
      /* iOS selectTopicMode: the old task goes; suggested mode then
         generates a fresh one (the screen triggers that). */
      return { ...s, topicMode: action.mode, task: null, generationError: null, ...clearedFeedback() };

    case 'SET_CUSTOM_TOPIC':
      /* iOS updateCustomTopic: editing the topic drops the task built from
         the old text. */
      return { ...s, customTopicText: action.text, task: null, generationError: null, ...clearedFeedback() };

    case 'SET_LANGUAGE':
      if (action.language.id === s.selectedLanguage.id) return s;
      return { ...s, selectedLanguage: action.language, ...clearedFeedback() };

    case 'SET_DIFFICULTY':
      if (action.difficulty === s.selectedDifficulty) return s;
      /* iOS: a new level brings new budgets — usage starts over. */
      return {
        ...s,
        selectedDifficulty: action.difficulty,
        ...clearedHints(),
        ...clearedAssistance(),
        ...clearedFeedback(),
      };

    case 'SET_ESSAY_TEXT': {
      const wordCount = computeWordCount(action.text);
      const min = s.task?.wordLimitMin ?? 0;
      const max = s.task?.wordLimitMax ?? Number.MAX_SAFE_INTEGER;
      /* Editing invalidates the previous grammar-check + score. */
      return {
        ...s,
        essayText: action.text,
        wordCount,
        validation: evaluateValidation(wordCount, min, max),
        ...clearedFeedback(),
      };
    }

    case 'GENERATION_START':
      return { ...s, isGenerating: true, generationError: null };

    case 'GENERATION_SUCCESS': {
      const { task } = action;
      const nextTitles = [...s.usedTaskTitles, task.title].slice(-AVOID_HISTORY_CAP);
      return {
        ...s,
        task,
        isGenerating: false,
        generationError: null,
        /* The learner's level stays as they picked it: the topic is written
           for it, so the AI never moves it (QA: B1 turned into A2). */
        essayText: '',
        wordCount: 0,
        validation: 'empty',
        usedTaskTitles: nextTitles,
        lastRecordedWordCount: 0,
        ...clearedFeedback(),
        ...clearedHints(),
        ...clearedAssistance(),
      };
    }

    case 'GENERATION_FAIL':
      return { ...s, isGenerating: false, generationError: action.error };

    case 'RESET_ESSAY':
      /* iOS resetEssay: text, score and every helper budget start over. */
      return {
        ...s,
        essayText: '',
        wordCount: 0,
        validation: 'empty',
        lastRecordedWordCount: 0,
        ...clearedFeedback(),
        ...clearedHints(),
        ...clearedAssistance(),
      };

    /* 4C2 — Hints */

    case 'HINT_START':
      return { ...s, isRequestingHint: true, hintError: null };

    case 'HINT_SUCCESS': {
      const hints = [...s.hints, action.hint];
      const hintsUsedCount = s.hintsUsedCount + 1;
      /* Re-score if one exists — independence depends on hint usage.
         iOS: recalculateScoreIfNeeded. */
      const score = rescore(s, { hintsUsedCount });
      return { ...s, hints, hintsUsedCount, isRequestingHint: false, hintError: null, score };
    }

    case 'HINT_FAIL':
      return { ...s, isRequestingHint: false, hintError: action.error };

    /* 4C2 — Check (grammar + score) */

    case 'CHECK_START':
      return { ...s, isChecking: true, checkError: null };

    case 'CHECK_SUCCESS':
      return {
        ...s,
        isChecking: false,
        checkError: null,
        grammarIssues: action.issues,
        score: action.score,
        taskCheck: action.taskCheck ?? null,
        lastRecordedWordCount: action.recordedWordCount ?? s.lastRecordedWordCount,
      };

    case 'CHECK_FAIL':
      return { ...s, isChecking: false, checkError: action.error };

    case 'CLEAR_FEEDBACK':
      return { ...s, ...clearedFeedback() };

    /* 4C3 — helper usage counters (re-score on change). */

    case 'RECORD_TRANSLATION': {
      const usedTranslations = s.usedTranslations + 1;
      return { ...s, usedTranslations, score: rescore(s, { usedTranslations }) };
    }

    case 'RECORD_SYNONYM': {
      const usedSynonyms = s.usedSynonyms + 1;
      return { ...s, usedSynonyms, score: rescore(s, { usedSynonyms }) };
    }

    case 'TOGGLE_SET_HINT': {
      const exists = s.setHints.some((h) => h.id === action.hint.id);
      return {
        ...s,
        setHints: exists
          ? s.setHints.filter((h) => h.id !== action.hint.id)
          : [...s.setHints, action.hint],
      };
    }

    case 'REMOVE_SET_HINT':
      return { ...s, setHints: s.setHints.filter((h) => h.id !== action.id) };

    default:
      return s;
  }
};

/* What to do with the grammar issues a check produced, given the two notes
   settings that govern saving them.

   The precedence is the whole point of this living in one named place:
   "ask before saving" outranks "save automatically". iOS runs the two
   independently, so switching both on saved silently and the asking setting
   appeared to be broken. Automatic still means the learner does not pick
   issues one by one — it asks once for the batch. */
export type EssayAutoSaveAction = 'ignore' | 'saveAll' | 'confirmAll';

export const autoSaveActionFor = (params: {
  autoSave: boolean;
  askFirst: boolean;
  issueCount: number;
}): EssayAutoSaveAction => {
  if (!params.autoSave || params.issueCount === 0) return 'ignore';
  return params.askFirst ? 'confirmAll' : 'saveAll';
};
