/* Wraps the essaySession reducer with the AI network calls.
   AbortControllers live in refs (one per side-effect kind) so unmount /
   rapid re-fires cancel in-flight fetches instead of leaking controllers
   or racing dispatches. */
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { logActivity, type LoggedActivity } from '@/lib/activity/activityStore';
import { recordPractice } from '@/lib/dailyPracticeStats';
import { checkGrammar } from '@/lib/grammarCheck';
import * as essayService from '@/lib/essayService';
import { scoreEssay } from '@/lib/essayScoring';
import {
  essayReducer,
  initialEssayState,
  type EssayAction,
} from '@/lib/essaySession';
import { checkTaskPoints, type EssayTaskCheck, type TaskCheckArgs } from '@/lib/essayTaskCheck';
import { HINTS_LIMIT, type EssayTopicMode, type GeneratedEssayTask } from '@/lib/essayTypes';
import { allowAI, countAI, hasAIAllowance } from '@/stores/premiumStore';

interface CachedTaskCheck {
  task: GeneratedEssayTask;
  key: string;
  check: EssayTaskCheck;
}

interface LoggedEssay {
  task: GeneratedEssayTask;
  /** Null if the save was skipped (signed out): the next check adds one. */
  record: LoggedActivity | null;
  percent: number;
  words: number;
}

const taskCheckKey = (args: TaskCheckArgs): string =>
  `${args.language.id}|${args.level}|${args.essayText}`;

export const useEssaySession = () => {
  const { t } = useTranslation();
  const [state, dispatch] = useReducer(essayReducer, undefined, initialEssayState);
  /** The task whose essay is already in the activity log, and its record. */
  const loggedRef = useRef<LoggedEssay | null>(null);
  const topicControllerRef = useRef<AbortController | null>(null);
  const hintControllerRef = useRef<AbortController | null>(null);
  const checkControllerRef = useRef<AbortController | null>(null);
  /** The last task-points answer, so checking the same essay again (after a
      failed grammar check, say) does not spend another AI action. */
  const taskCheckCacheRef = useRef<CachedTaskCheck | null>(null);

  /* Cancel every in-flight request on unmount. */
  useEffect(
    () => () => {
      topicControllerRef.current?.abort();
      hintControllerRef.current?.abort();
      checkControllerRef.current?.abort();
    },
    [],
  );

  const generateTopic = useCallback(async (modeOverride?: EssayTopicMode) => {
    /* The mode switch dispatches and generates in one click, before the new
       mode reaches this closure — so the caller can name it. */
    const mode = modeOverride ?? state.topicMode;
    topicControllerRef.current?.abort();
    const controller = new AbortController();
    topicControllerRef.current = controller;

    if (mode === 'custom' && state.customTopicText.trim().length === 0) {
      dispatch({ type: 'GENERATION_FAIL', error: t('writing.essays.error.emptyCustomTopic') });
      return;
    }
    /* The limit dialog opens too, but once it is closed the page itself has
       to say why no topic came (QA: the click seemed to do nothing). */
    if (!allowAI('ai')) {
      dispatch({ type: 'GENERATION_FAIL', error: t('premium.limit.title.ai') });
      return;
    }

    dispatch({ type: 'GENERATION_START' });
    try {
      const task =
        mode === 'suggested'
          ? await essayService.generateSuggestedTask(
              state.selectedLanguage,
              state.usedTaskTitles,
              state.selectedDifficulty,
              controller.signal,
            )
          : await essayService.generateCustomTopicTask(
              state.customTopicText,
              state.selectedLanguage,
              state.selectedDifficulty,
              controller.signal,
            );
      if (topicControllerRef.current !== controller) return;
      countAI('ai');
      dispatch({ type: 'GENERATION_SUCCESS', task });
    } catch (e) {
      if (controller.signal.aborted) return;
      const message =
        e instanceof Error && e.message ? e.message : t('writing.essays.error.generationFailed');
      dispatch({ type: 'GENERATION_FAIL', error: message });
    }
  }, [
    state.topicMode, state.customTopicText, state.selectedLanguage, state.usedTaskTitles,
    state.selectedDifficulty, t,
  ]);

  const requestHint = useCallback(async () => {
    if (!state.task) return;
    if (state.isRequestingHint) return;
    const limit = HINTS_LIMIT[state.selectedDifficulty];
    if (state.hintsUsedCount >= limit) return;
    if (!allowAI('ai')) return;

    hintControllerRef.current?.abort();
    const controller = new AbortController();
    hintControllerRef.current = controller;

    dispatch({ type: 'HINT_START' });
    try {
      const hint = await essayService.generateHint(
        {
          language: state.selectedLanguage,
          level: state.selectedDifficulty,
          topicTitle: state.task.title,
          task: state.task.task,
          essayText: state.essayText,
          previousHints: state.hints.map((h) => h.text),
        },
        controller.signal,
      );
      if (hintControllerRef.current !== controller) return;
      countAI('ai');
      dispatch({ type: 'HINT_SUCCESS', hint });
    } catch (e) {
      if (controller.signal.aborted) return;
      const message =
        e instanceof Error && e.message ? e.message : t('writing.essays.hint.error');
      dispatch({ type: 'HINT_FAIL', error: message });
    }
  }, [
    state.task, state.isRequestingHint, state.selectedDifficulty, state.hintsUsedCount,
    state.selectedLanguage, state.essayText, state.hints, t,
  ]);

  const checkEssay = useCallback(async () => {
    if (!state.task) return;
    if (state.validation !== 'valid') return;
    if (state.isChecking) return;

    checkControllerRef.current?.abort();
    const controller = new AbortController();
    checkControllerRef.current = controller;

    const task = state.task;
    const taskArgs: TaskCheckArgs = {
      language: state.selectedLanguage,
      level: state.selectedDifficulty,
      topicTitle: task.title,
      task: task.task,
      essayText: state.essayText,
    };
    /* Never throws: without the AI's answer the essay is scored on the
       device alone, as before, and the card says the points went unchecked.
       It uses one free AI action, but never opens the Premium prompt — the
       check itself stays free. */
    const runTaskCheck = async (): Promise<EssayTaskCheck> => {
      const key = taskCheckKey(taskArgs);
      const cached = taskCheckCacheRef.current;
      if (cached && cached.task === task && cached.key === key) return cached.check;
      if (!hasAIAllowance('ai')) return { status: 'unchecked', reason: 'limit' };
      try {
        const points = await checkTaskPoints(taskArgs, controller.signal);
        countAI('ai');
        const check: EssayTaskCheck = { status: 'checked', points };
        taskCheckCacheRef.current = { task, key, check };
        return check;
      } catch {
        return { status: 'unchecked', reason: 'failed' };
      }
    };

    dispatch({ type: 'CHECK_START' });
    try {
      const [issues, taskCheck] = await Promise.all([
        checkGrammar(state.essayText, state.selectedLanguage, controller.signal),
        runTaskCheck(),
      ]);
      if (checkControllerRef.current !== controller) return;
      const score = scoreEssay({
        text: state.essayText,
        topic: state.task.title,
        wordLimitMin: state.task.wordLimitMin,
        wordLimitMax: state.task.wordLimitMax,
        grammarIssues: issues,
        usedHints: state.hintsUsedCount,
        usedTranslations: state.usedTranslations,
        usedSynonyms: state.usedSynonyms,
        difficulty: state.selectedDifficulty,
        taskPoints: taskCheck.status === 'checked' ? taskCheck.points : undefined,
      });
      /* Count only words not already counted by an earlier check of this
         essay towards today's writing goal (iOS recordWritingPracticeStats). */
      const delta = state.wordCount - state.lastRecordedWordCount;
      dispatch({
        type: 'CHECK_SUCCESS',
        issues,
        score,
        taskCheck,
        recordedWordCount: delta > 0 ? state.wordCount : undefined,
      });
      if (delta > 0) recordPractice({ skill: 'writing', value: delta, sourceModeID: 'essays' });
      /* One essay is one exercise: checking it again after edits doesn't
         count it twice, but the log shows the latest score (QA: it kept 84
         after a re-check gave 96). */
      const logged = loggedRef.current?.task === task ? loggedRef.current : null;
      const unchanged =
        logged !== null && logged.percent === score.total && logged.words === state.wordCount;
      if (!unchanged) {
        const record = logActivity(
          { kind: 'essay', title: task.title, percent: score.total, words: state.wordCount },
          logged?.record,
        );
        loggedRef.current = {
          task,
          record: record ?? logged?.record ?? null,
          percent: score.total,
          words: state.wordCount,
        };
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      const message =
        e instanceof Error && e.message ? e.message : t('writing.essays.check.error');
      dispatch({ type: 'CHECK_FAIL', error: message });
    }
  }, [
    state.task, state.validation, state.isChecking, state.essayText,
    state.selectedLanguage, state.selectedDifficulty, state.hintsUsedCount,
    state.usedTranslations, state.usedSynonyms, state.wordCount, state.lastRecordedWordCount, t,
  ]);

  return {
    state,
    dispatch: dispatch as React.Dispatch<EssayAction>,
    generateTopic,
    requestHint,
    checkEssay,
  };
};
