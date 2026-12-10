/* Shadowing session — web port of ShadowingViewModel, minus Azure scoring.
   Loads AI phrases, walks them one at a time, speaks the model audio (TTS) and
   lets the learner record + play themselves back. */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import { logActivity } from '@/lib/activity/activityStore';
import { recordPractice } from '@/lib/dailyPracticeStats';
import {
  fetchShadowingPhrases,
  recentShadowingPhrases,
  rememberShadowingPhrases,
  type ShadowingCategoryId,
  type ShadowingError,
  type ShadowingPhrase,
} from '@/lib/shadowing';
import { voiceLocaleFor } from '@/lib/voiceLocales';
import { speakListening, stopListeningSpeech } from '@/lib/speech';

export interface ShadowingSetup {
  languageId: string;
  level: string;
  category: ShadowingCategoryId;
  count: number;
}

export const useShadowing = (setup: ShadowingSetup) => {
  const [phrases, setPhrases] = useState<ShadowingPhrase[]>([]);
  const [index, setIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  /* A phrase counts as practised once the learner recorded themselves on it
     — or, in a browser that cannot record at all, listened to it. Moving on
     with "Next phrase" is not practice: walking through all eight without a
     sound read "All phrases practised!" and banked 8 in Stats (QA). */
  const [practisedIds, setPractisedIds] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  const recorder = useVoiceRecorder();
  const locale = voiceLocaleFor(setup.languageId);
  const seededRef = useRef(false);
  const loadingRef = useRef(false);
  const sessionStartedAtRef = useRef<number | null>(null);
  const recordedRef = useRef(false);

  const load = useCallback(() => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setIsLoading(true);
    setError(null);
    void fetchShadowingPhrases({
      languageId: setup.languageId,
      level: setup.level,
      category: setup.category,
      count: setup.count,
      avoidPhrases: recentShadowingPhrases(setup.languageId, setup.level, setup.category),
    })
      .then((result) => {
        setPhrases(result);
        setIndex(0);
        setPractisedIds([]);
        setFinished(false);
        sessionStartedAtRef.current = Date.now();
        recordedRef.current = false;
        rememberShadowingPhrases(
          setup.languageId,
          setup.level,
          setup.category,
          result.map((p) => p.text),
        );
      })
      .catch((e: ShadowingError) => setError(e.message))
      .finally(() => {
        setIsLoading(false);
        loadingRef.current = false;
      });
  }, [setup.languageId, setup.level, setup.category, setup.count]);

  /* Ref guard only — cancelling in cleanup would drop the sole request
     under StrictMode's mount→cleanup→mount (see the 7B note). */
  useEffect(() => {
    if (seededRef.current) return;
    seededRef.current = true;
    load();
  }, [load]);

  const current = phrases[index] ?? null;

  const markPractised = useCallback((id: string) => {
    setPractisedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  /* A take recorded on this phrase is what makes it practised. */
  const currentId = current?.id ?? null;
  useEffect(() => {
    if (currentId && recorder.hasRecording) markPractised(currentId);
  }, [currentId, recorder.hasRecording, markPractised]);

  const listen = useCallback(() => {
    if (!current) return;
    if (!recorder.supported) markPractised(current.id);
    stopListeningSpeech();
    setIsSpeaking(true);
    speakListening(current.text, {
      locale,
      rate: 0.9, // slightly slow: shadowing is about matching rhythm
      voiceType: 'default',
      onEnd: () => setIsSpeaking(false),
    });
  }, [current, locale, recorder.supported, markPractised]);

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next >= phrases.length) return;
      stopListeningSpeech();
      setIsSpeaking(false);
      recorder.reset();
      setFinished(false);
      setIndex(next);
    },
    [phrases.length, recorder],
  );

  /** "Next phrase", or "Finish" on the last one. */
  const advance = useCallback(() => {
    if (!current) return;
    if (index < phrases.length - 1) goTo(index + 1);
    else setFinished(true);
  }, [current, index, phrases.length, goTo]);

  /* iOS records the session's wall-clock seconds from ShadowingViewModel's
     endSession; here "Finish" ends it. Only the phrases actually practised
     are banked, and a session with none banks nothing. */
  useEffect(() => {
    if (!finished || recordedRef.current) return;
    if (practisedIds.length === 0) return;
    const startedAt = sessionStartedAtRef.current;
    if (startedAt === null) return;
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    if (seconds <= 0) return;
    recordedRef.current = true;
    recordPractice({ skill: 'speaking', value: seconds, sourceModeID: 'shadowing' });
    logActivity({ kind: 'speaking', mode: 'shadowing', durationSec: seconds, items: practisedIds.length });
  }, [finished, practisedIds.length]);

  useEffect(() => {
    return () => stopListeningSpeech();
  }, []);

  return {
    phrases,
    current,
    index,
    total: phrases.length,
    isLoading,
    error,
    isSpeaking,
    practisedCount: practisedIds.length,
    isCurrentPractised: current ? practisedIds.includes(current.id) : false,
    finished,
    recorder,
    listen,
    next: () => goTo(index + 1),
    previous: () => goTo(index - 1),
    advance,
    reload: load,
  };
};
