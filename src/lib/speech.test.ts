import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pickVoice, speak } from './speech';

describe('speak', () => {
  const cancel = vi.fn();
  const speakFn = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('speechSynthesis', { cancel, speak: speakFn, getVoices: () => [] });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string;
        lang = '';
        rate = 1;
        pitch = 1;
        voice: unknown = null;
        constructor(t: string) {
          this.text = t;
        }
      },
    );
    cancel.mockClear();
    speakFn.mockClear();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('cancels then speaks with the given language', () => {
    speak('hello', 'en-US');
    expect(cancel).toHaveBeenCalledOnce();
    expect(speakFn).toHaveBeenCalledOnce();
    const utterance = speakFn.mock.calls[0][0];
    expect(utterance.text).toBe('hello');
    expect(utterance.lang).toBe('en-US');
  });

  it('is a no-op for blank text', () => {
    speak('   ', 'en-US');
    expect(speakFn).not.toHaveBeenCalled();
  });

  it('reads slower than normal speech, as the iOS app does', () => {
    speak('hello', 'en-US');
    expect(speakFn.mock.calls[0][0].rate).toBeLessThan(1);
  });
});

const voice = (name: string, lang: string) => ({ name, lang }) as SpeechSynthesisVoice;

describe('pickVoice — the best voice, as iOS bestVoice does', () => {
  it('prefers a natural or premium voice over the basic one', () => {
    const voices = [
      voice('Microsoft David - English (United States)', 'en-US'),
      voice('Microsoft Aria Online (Natural) - English (United States)', 'en-US'),
      voice('Google US English', 'en-US'),
    ];
    expect(pickVoice('en-US', voices)?.name).toContain('Natural');
  });

  it('keeps to the exact language when it has one', () => {
    const voices = [voice('Google UK English Female', 'en-GB'), voice('Microsoft Zira', 'en-US')];
    expect(pickVoice('en-US', voices)?.name).toBe('Microsoft Zira');
  });

  it('falls back to the same language in another region, then to nothing', () => {
    const voices = [voice('Google UK English Female', 'en-GB')];
    expect(pickVoice('en-US', voices)?.name).toBe('Google UK English Female');
    expect(pickVoice('uk-UA', voices)).toBeUndefined();
  });
});
