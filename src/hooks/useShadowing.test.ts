/* Shadowing counts only phrases the learner actually practised.

   QA: walking through all eight phrases with "Next phrase", without listening
   or recording, read "All phrases practised!" and put "8 done" in Stats. */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const recorder = vi.hoisted(() => ({
  supported: true,
  isRecording: false,
  recording: null as null | { url: string },
  error: null,
  hasRecording: false,
  start: vi.fn(),
  stop: vi.fn(),
  toggle: vi.fn(),
  play: vi.fn(),
  reset: vi.fn(),
  clearError: vi.fn(),
}));
const logActivity = vi.hoisted(() => vi.fn());
const recordPractice = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useVoiceRecorder', () => ({ useVoiceRecorder: () => recorder }));
vi.mock('@/lib/activity/activityStore', () => ({ logActivity }));
vi.mock('@/lib/dailyPracticeStats', () => ({ recordPractice }));
vi.mock('@/lib/speech', () => ({ speakListening: vi.fn(), stopListeningSpeech: vi.fn() }));
vi.mock('@/lib/shadowing', () => ({
  fetchShadowingPhrases: () =>
    Promise.resolve([
      { id: 'p1', text: 'Good morning' },
      { id: 'p2', text: 'See you later' },
      { id: 'p3', text: 'How are you?' },
    ]),
  recentShadowingPhrases: () => [],
  rememberShadowingPhrases: vi.fn(),
}));

import { useShadowing } from './useShadowing';

const setup = { languageId: 'english', level: 'B1', category: 'daily' as const, count: 3 };

const started = async () => {
  const hook = renderHook(() => useShadowing(setup));
  await waitFor(() => expect(hook.result.current.total).toBe(3));
  return hook;
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  recorder.supported = true;
  recorder.hasRecording = false;
  logActivity.mockClear();
  recordPractice.mockClear();
});

describe('useShadowing', () => {
  it('clicking through every phrase practises none and banks nothing', async () => {
    const { result } = await started();
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i < 3; i++) act(() => result.current.advance());

    expect(result.current.finished).toBe(true);
    expect(result.current.practisedCount).toBe(0);
    expect(logActivity).not.toHaveBeenCalled();
    expect(recordPractice).not.toHaveBeenCalled();
  });

  it('a phrase recorded on counts; Finish banks only those', async () => {
    const { result, rerender } = await started();
    vi.advanceTimersByTime(30_000);

    recorder.hasRecording = true; // a take on phrase 1
    rerender();
    expect(result.current.isCurrentPractised).toBe(true);
    recorder.hasRecording = false; // moving on drops the take
    act(() => result.current.advance());
    act(() => result.current.advance());
    act(() => result.current.advance());

    expect(result.current.practisedCount).toBe(1);
    expect(logActivity).toHaveBeenCalledTimes(1);
    expect(logActivity).toHaveBeenCalledWith(expect.objectContaining({ mode: 'shadowing', items: 1 }));
  });

  it('in a browser that cannot record, listening is what counts', async () => {
    recorder.supported = false;
    const { result } = await started();
    act(() => result.current.listen());
    expect(result.current.practisedCount).toBe(1);
    act(() => result.current.advance());
    expect(result.current.practisedCount).toBe(1);
  });

  it('going back after Finish reopens the session', async () => {
    const { result } = await started();
    for (let i = 0; i < 3; i++) act(() => result.current.advance());
    expect(result.current.finished).toBe(true);
    act(() => result.current.previous());
    expect(result.current.finished).toBe(false);
  });
});
