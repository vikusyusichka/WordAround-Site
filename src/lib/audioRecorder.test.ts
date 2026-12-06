import { describe, expect, it, vi } from 'vitest';

import { micError, pickMimeType } from './audioRecorder';

describe('pickMimeType', () => {
  it('prefers opus-in-webm when the browser supports it (Chromium)', () => {
    expect(pickMimeType(() => true)).toBe('audio/webm;codecs=opus');
  });

  it('falls back to mp4 when only that is supported (Safari)', () => {
    expect(pickMimeType((t) => t === 'audio/mp4')).toBe('audio/mp4');
  });

  it('returns undefined when nothing matches, so the recorder uses its default', () => {
    expect(pickMimeType(() => false)).toBeUndefined();
  });
});

/* QA: Record in Pronunciation Trainer and Shadowing only ever said "Could not
   start recording." — Claude's built-in browser has no microphone at all. */
describe('micError', () => {
  const named = (name: string) => new DOMException('x', name);

  it('tells a missing microphone from a refused or busy one', () => {
    expect(micError(named('NotFoundError')).code).toBe('no-microphone');
    expect(micError(named('OverconstrainedError')).code).toBe('no-microphone');
    expect(micError(named('NotAllowedError')).code).toBe('permission');
    expect(micError(named('SecurityError')).code).toBe('permission');
    expect(micError(named('NotReadableError')).code).toBe('busy');
  });

  it('anything else stays "failed" and leaves its name in the console', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(micError(named('WeirdError')).code).toBe('failed');
    expect(warn).toHaveBeenCalledWith('Microphone could not start:', 'WeirdError');
    warn.mockRestore();
  });
});
