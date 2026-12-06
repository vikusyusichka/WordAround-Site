/* Counts time in the app for the signed-in learner and adds it to the day's
   totals in their account (see lib/activity/activityClock for what counts).

   Saves every two minutes, and at once when the tab is hidden or closed —
   `visibilitychange` covers a phone switching apps, after which the page may
   be killed without a `pagehide`. Mounted once, at the root, so pages shared
   by link count too when the visitor is signed in. */
import { useEffect, useRef } from 'react';
import { useRouterState } from '@tanstack/react-router';

import { useUid } from '@/hooks/useUid';
import {
  drain,
  initialClockState,
  isEmpty,
  pause,
  restore,
  tick,
  TICK_MS,
  type ClockReading,
} from '@/lib/activity/activityClock';
import { EXERCISE_LOGGED_EVENT, saveActivityTime } from '@/lib/activity/activityStore';
import { areaForPath, type ActivityArea } from '@/lib/activity/model';

export const SAVE_EVERY_MS = 2 * 60_000;

/** My stats — the page that shows the saved time. */
const isStatsPath = (pathname: string): boolean => /^\/stats(\/|$)/.test(pathname);

const INPUT_EVENTS = ['pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart', 'mousemove'] as const;

/** Audio, video or read-aloud speech playing: listening counts without input. */
const mediaPlaying = (): boolean => {
  try {
    if (typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis.speaking) return true;
  } catch {
    /* some browsers throw when speech is unavailable */
  }
  return Array.from(document.querySelectorAll<HTMLMediaElement>('audio, video')).some(
    (m) => !m.paused && !m.ended,
  );
};

export const useActivityTracker = (): void => {
  const uid = useUid();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const areaRef = useRef<ActivityArea>(areaForPath(pathname));
  /** Books the time so far to the current area; set while tracking. */
  const tickNowRef = useRef<(() => void) | null>(null);
  /** Writes what is booked so far to the account; set while tracking. */
  const saveNowRef = useRef<(() => void) | null>(null);

  /* Moving to another page: what was spent so far belongs to the page left. */
  useEffect(() => {
    tickNowRef.current?.();
    areaRef.current = areaForPath(pathname);
    /* The stats page reads the saved totals. Waiting up to two minutes for
       the next save showed the exercises just done next to a time of 0 s
       (QA), so the time so far is saved on the way in. */
    if (isStatsPath(pathname)) saveNowRef.current?.();
  }, [pathname]);

  useEffect(() => {
    if (!uid) return;
    let state = initialClockState();
    let lastInputAt = Date.now();
    let lastSaveAt = Date.now();

    const reading = (visible = document.visibilityState === 'visible'): ClockReading => ({
      now: Date.now(),
      visible,
      lastInputAt,
      mediaPlaying: mediaPlaying(),
      area: areaRef.current,
    });

    const save = () => {
      lastSaveAt = Date.now();
      const [next, time] = drain(state);
      state = next;
      if (isEmpty(time)) return;
      void saveActivityTime(uid, time).then((saved) => {
        /* Kept for the next try rather than lost. */
        if (!saved) state = restore(state, time);
      });
    };

    const onInput = () => {
      lastInputAt = Date.now();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        /* It was in front until now. */
        state = pause(state, reading(true));
        save();
      } else {
        lastInputAt = Date.now();
        state = tick(state, reading());
      }
    };

    const onPageHide = () => {
      state = pause(state, reading());
      save();
    };

    /* An exercise just finished: its time goes out with it, so the time in
       the app shown next to it (by a teacher, too) is not still 0 s. */
    const onExerciseLogged = () => {
      state = tick(state, reading());
      save();
    };

    tickNowRef.current = () => {
      state = tick(state, reading());
    };
    saveNowRef.current = () => {
      state = tick(state, reading());
      save();
    };
    state = tick(state, reading());

    const interval = window.setInterval(() => {
      state = tick(state, reading());
      if (Date.now() - lastSaveAt >= SAVE_EVERY_MS) save();
    }, TICK_MS);

    for (const name of INPUT_EVENTS) {
      window.addEventListener(name, onInput, { passive: true, capture: true });
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener(EXERCISE_LOGGED_EVENT, onExerciseLogged);

    return () => {
      window.clearInterval(interval);
      for (const name of INPUT_EVENTS) {
        window.removeEventListener(name, onInput, { capture: true });
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener(EXERCISE_LOGGED_EVENT, onExerciseLogged);
      tickNowRef.current = null;
      saveNowRef.current = null;
      /* Signing out or leaving: save what is left. */
      state = pause(state, reading());
      save();
    };
  }, [uid]);
};
