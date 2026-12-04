/* Runs a Memorize session for one set: holds the session (memorizeSession.ts),
   keeps it in localStorage after every step so a reload carries on, reads the
   prompt aloud when sound is on, and writes what the session learns to the
   set's progress through useCardProgress — the same store the flashcards use,
   so the tabs on the set page reflect it straight away. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { progressScopeFor, useCardProgress } from '@/hooks/useCardProgress';
import { useUid } from '@/hooks/useUid';
import { logActivity } from '@/lib/activity/activityStore';
import type { Flashcard, FlashcardSet } from '@/lib/models';
import {
  answerOf,
  continueSession,
  currentQuestion,
  hardCardIds,
  nextRound as nextRoundOf,
  promptLang,
  promptOf,
  restoreSession,
  sessionOrder,
  startSession,
  submitAnswer,
  type MemorizeQuestion,
  type MemorizeSettings,
  type MemorizeState,
  type ProgressEffect,
} from '@/lib/memorizeSession';
import {
  clearMemorizeSession,
  loadMemorizeSession,
  loadMemorizeSettings,
  saveMemorizeSession,
  saveMemorizeSettings,
} from '@/lib/memorizeStorage';
import { speak } from '@/lib/speech';

/** How long "Correct!" stays up before the next question. */
export const CORRECT_PAUSE_MS = 900;

export type MemorizeMode =
  /** Reading the saved progress. */
  | 'loading'
  /** A session from an earlier visit is waiting: continue or start over. */
  | 'resume'
  /** Nothing to study with these settings (e.g. every card mastered). */
  | 'empty'
  | 'active';

export interface Memorize {
  mode: MemorizeMode;
  session: MemorizeState | null;
  /** The waiting session offered on 'resume'. */
  savedSession: MemorizeState | null;
  settings: MemorizeSettings;
  question: MemorizeQuestion | null;
  card: Flashcard | null;
  prompt: string;
  expected: string;
  cardsById: Map<string, Flashcard>;
  resume: () => void;
  startOver: () => void;
  practiceHard: () => void;
  /** Saves settings; restarts the session when they change what is asked. */
  applySettings: (next: MemorizeSettings) => void;
  submit: (given: string) => void;
  next: () => void;
  overrule: () => void;
  nextRound: () => void;
  speakPrompt: () => void;
}

/** Settings that change the questions themselves (sound does not). */
export const changesSession = (a: MemorizeSettings, b: MemorizeSettings): boolean =>
  a.direction !== b.direction ||
  a.choice !== b.choice ||
  a.written !== b.written ||
  a.includeMastered !== b.includeMastered;

export const useMemorize = (set: FlashcardSet): Memorize => {
  const uid = useUid();
  const progress = useCardProgress(set.id, progressScopeFor(set));
  const { update } = progress;
  const cards = set.cards;

  const [settings, setSettings] = useState<MemorizeSettings>(loadMemorizeSettings);
  const [session, setSession] = useState<MemorizeState | null>(null);
  const [savedSession, setSavedSession] = useState<MemorizeState | null>(null);
  const [mode, setMode] = useState<MemorizeMode>('loading');

  const cardsById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const ctx = useMemo(() => ({ allCards: cards, random: Math.random }), [cards]);

  const begin = useCallback(
    (order: string[], withSettings: MemorizeSettings) => {
      if (order.length === 0) {
        setSession(null);
        setMode('empty');
        if (uid) clearMemorizeSession(uid, set.id);
        return;
      }
      setSession(startSession(order, withSettings, cards));
      setSavedSession(null);
      setMode('active');
    },
    [cards, uid, set.id],
  );

  const startFresh = useCallback(
    (withSettings: MemorizeSettings) =>
      begin(sessionOrder(cards, progress.statuses, withSettings.includeMastered), withSettings),
    [begin, cards, progress.statuses],
  );

  /* Once the saved progress is in: offer a waiting session, or start one. Runs
     once — later progress writes must not restart a session in play. */
  const started = useRef(false);
  useEffect(() => {
    if (started.current || progress.isLoading || !uid) return;
    started.current = true;
    const saved = restoreSession(loadMemorizeSession(uid, set.id), cards);
    if (saved && saved.phase !== 'finished') {
      setSavedSession(saved);
      setMode('resume');
    } else {
      startFresh(settings);
    }
  }, [progress.isLoading, uid, set.id, cards, settings, startFresh]);

  /* Every step is saved, so leaving and coming back continues it. A finished
     session is nothing to continue, so it is dropped. */
  useEffect(() => {
    if (!uid || mode !== 'active' || !session) return;
    if (session.phase === 'finished') clearMemorizeSession(uid, set.id);
    else saveMemorizeSession(uid, set.id, session);
  }, [uid, set.id, mode, session]);

  /* A finished session is one practice of the set, for the activity log. Its
     clock starts at the first answer given on this visit. */
  const answeringSinceRef = useRef<number | null>(null);
  const loggedSessionRef = useRef<MemorizeState | null>(null);
  useEffect(() => {
    if (mode !== 'active' || session?.phase !== 'finished' || loggedSessionRef.current === session) return;
    loggedSessionRef.current = session;
    const startedAt = answeringSinceRef.current ?? undefined;
    answeringSinceRef.current = null;
    if (session.answers === 0) return;
    logActivity({
      kind: 'memorize',
      refId: set.id,
      title: set.title,
      startedAt,
      correct: session.correctAnswers,
      total: session.answers,
      items: session.order.length,
    });
  }, [mode, session, set.id, set.title]);

  const apply = useCallback(
    (result: { state: MemorizeState; effect: ProgressEffect }) => {
      setSession(result.state);
      if (result.effect) update({ [result.effect.cardId]: result.effect.status });
    },
    [update],
  );

  const question = session ? currentQuestion(session) : null;
  const card = question ? (cardsById.get(question.cardId) ?? null) : null;
  const direction = session?.direction ?? settings.direction;
  const prompt = card ? promptOf(card, direction) : '';
  const expected = card ? answerOf(card, direction) : '';

  const next = useCallback(() => {
    if (session) apply(continueSession(session, ctx));
  }, [session, ctx, apply]);

  const overrule = useCallback(() => {
    if (session) apply(continueSession(session, ctx, true));
  }, [session, ctx, apply]);

  /* A right answer moves on by itself after a beat; Enter skips the wait. */
  const isCorrectVerdict = session?.phase === 'feedback' && session.feedback?.correct === true;
  useEffect(() => {
    if (!isCorrectVerdict) return;
    const timer = setTimeout(next, CORRECT_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [isCorrectVerdict, next]);

  const speakPrompt = useCallback(() => {
    if (prompt) speak(prompt, promptLang(direction));
  }, [prompt, direction]);

  /* Sound on: read each new question aloud once, as it appears. */
  const questionKey =
    session && question && session.phase === 'question'
      ? `${session.round}:${session.answers}:${question.cardId}:${question.stage}`
      : null;
  useEffect(() => {
    if (questionKey && settings.sound) speakPrompt();
    // Only a new question should speak — not a settings or prompt re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionKey]);

  return {
    mode,
    session,
    savedSession,
    settings,
    question,
    card,
    prompt,
    expected,
    cardsById,
    resume: () => {
      if (!savedSession) return;
      setSession(savedSession);
      setSavedSession(null);
      setMode('active');
    },
    startOver: () => startFresh(settings),
    practiceHard: () => {
      if (session) begin(hardCardIds(session), settings);
    },
    applySettings: (nextSettings) => {
      const restart = changesSession(settings, nextSettings);
      setSettings(nextSettings);
      saveMemorizeSettings(nextSettings);
      if (restart || mode === 'empty') startFresh(nextSettings);
    },
    submit: (given) => {
      answeringSinceRef.current ??= Date.now();
      if (session) setSession(submitAnswer(session, given, cards));
    },
    next,
    overrule,
    nextRound: () => {
      if (session) setSession(nextRoundOf(session, ctx));
    },
    speakPrompt,
  };
};
