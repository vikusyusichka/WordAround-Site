/* The Test of one set: settings → the questions → the result.

   The settings last used come back from this browser, fitted to the set (a
   set of 8 cards can't have 20 questions, and a set where every card has the
   same translation can only be tested in writing). Answers stay in memory: a
   test left half-way is simply gone, and none of it touches card progress. */
import { useCallback, useMemo, useState } from 'react';

import { logActivity } from '@/lib/activity/activityStore';
import { requiredQuestions, type Assignment } from '@/lib/assignments/model';
import { promptLang } from '@/lib/memorizeSession';
import type { FlashcardSet } from '@/lib/models';
import {
  availableTypes,
  buildSetTest,
  effectiveSettings,
  gradeSetTest,
  MAX_SET_TEST_QUESTIONS,
  testableCards,
  type SetTestAnswers,
  type SetTestQuestion,
  type SetTestQuestionType,
  type SetTestResult,
  type SetTestSettings,
} from '@/lib/setTestSession';
import { loadSetTestSettings, saveSetTestSettings } from '@/lib/setTestStorage';
import { speak } from '@/lib/speech';

export type SetTestPhase = 'setup' | 'taking' | 'results';

export interface SetTestRun {
  phase: SetTestPhase;
  /** What the setup shows, already fitted to this set. */
  settings: SetTestSettings;
  /** Kinds this set can be tested with in the chosen direction. */
  allowedTypes: SetTestQuestionType[];
  /** The most questions this set can give. 0: nothing to test. */
  maxCount: number;
  /** The fewest questions allowed: more than 1 when homework asks for them. */
  minCount: number;
  questions: SetTestQuestion[];
  answers: SetTestAnswers;
  result: SetTestResult | null;
  /** How long the last handed-in test took. */
  durationMs: number;
  changeSettings: (next: SetTestSettings) => void;
  start: () => void;
  answer: (index: number, value: string) => void;
  submit: () => void;
  /** New questions, same settings. */
  retake: () => void;
  /** Back to the settings. */
  setup: () => void;
  speakPrompt: (question: SetTestQuestion) => void;
}

/** `homework`: the assignment the test was started from. The test starts
    with at least the questions it needs, whatever count was used last (QA: a
    count of 1 carried over and one question of 20 counted as the homework),
    and the attempt is logged for that assignment alone (QA: one test closed
    two assignments on the same set). */
export const useSetTest = (
  set: FlashcardSet,
  now: () => number = Date.now,
  homework: Assignment | null = null,
): SetTestRun => {
  const minQuestions = homework ? requiredQuestions(homework, set.id) : null;
  const assignmentId = homework?.id;
  const cards = set.cards;
  const [draft, setDraft] = useState<SetTestSettings>(loadSetTestSettings);
  const [phase, setPhase] = useState<SetTestPhase>('setup');
  const [questions, setQuestions] = useState<SetTestQuestion[]>([]);
  const [answers, setAnswers] = useState<SetTestAnswers>({});
  const [result, setResult] = useState<SetTestResult | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [durationMs, setDurationMs] = useState(0);

  const maxCount = Math.min(testableCards(cards).length, MAX_SET_TEST_QUESTIONS);
  const minCount = Math.min(Math.max(1, minQuestions ?? 1), Math.max(1, maxCount));
  const settings = useMemo(() => {
    const fitted = effectiveSettings(draft, cards);
    return fitted.count < minCount && maxCount > 0 ? { ...fitted, count: minCount } : fitted;
  }, [draft, cards, minCount, maxCount]);
  const allowedTypes = useMemo(() => availableTypes(cards, draft.direction), [cards, draft.direction]);

  const begin = useCallback(
    (fitted: SetTestSettings) => {
      setQuestions(buildSetTest(cards, fitted));
      setAnswers({});
      setResult(null);
      setStartedAt(now());
      setPhase('taking');
    },
    [cards, now],
  );

  const start = useCallback(() => {
    if (maxCount === 0) return;
    saveSetTestSettings(settings);
    begin(settings);
  }, [begin, maxCount, settings]);

  const answer = useCallback((index: number, value: string) => {
    setAnswers((prev) => ({ ...prev, [index]: value }));
  }, []);

  const submit = useCallback(() => {
    const graded = gradeSetTest(questions, answers);
    setResult(graded);
    setDurationMs(Math.max(0, now() - startedAt));
    setPhase('results');
    logActivity({
      kind: 'setTest',
      refId: set.id,
      title: set.title,
      startedAt,
      correct: graded.correct,
      total: graded.total,
      percent: graded.percent,
      ...(assignmentId ? { assignmentId } : {}),
    });
  }, [questions, answers, now, startedAt, set.id, set.title, assignmentId]);

  const retake = useCallback(() => begin(settings), [begin, settings]);

  const setup = useCallback(() => setPhase('setup'), []);

  const speakPrompt = useCallback(
    (question: SetTestQuestion) => speak(question.prompt, promptLang(settings.direction)),
    [settings.direction],
  );

  return {
    phase,
    settings,
    allowedTypes,
    maxCount,
    minCount,
    questions,
    answers,
    result,
    durationMs,
    changeSettings: setDraft,
    start,
    answer,
    submit,
    retake,
    setup,
    speakPrompt,
  };
};
