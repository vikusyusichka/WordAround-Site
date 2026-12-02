/* Text-to-speech via the Web Speech API — web substitute for iOS
   AVSpeechSynthesizer. No-op where speechSynthesis is unavailable. */

/* iOS picks the best installed voice for the language — premium, then
   enhanced, then any (FlashcardSetDetailViewModel.bestVoice). Browsers expose
   no quality flag, but the good voices say so in their names: Edge's
   "… Online (Natural)", Chrome's "Google …", Safari's "(Premium)" and
   "(Enhanced)". Those go first; the basic system voice is the fallback. */
const QUALITY_HINTS = ['natural', 'premium', 'enhanced', 'neural', 'google'];

const voiceRank = (voice: SpeechSynthesisVoice): number => {
  const name = voice.name.toLowerCase();
  const hint = QUALITY_HINTS.findIndex((h) => name.includes(h));
  return hint === -1 ? QUALITY_HINTS.length : hint;
};

export const pickVoice = (
  lang: string,
  voices: SpeechSynthesisVoice[] = window.speechSynthesis.getVoices(),
): SpeechSynthesisVoice | undefined => {
  const exact = voices.filter((v) => v.lang.replace('_', '-') === lang);
  const prefix = lang.split('-')[0];
  const pool =
    exact.length > 0 ? exact : voices.filter((v) => v.lang.split(/[-_]/)[0] === prefix);
  return [...pool].sort((a, b) => voiceRank(a) - voiceRank(b))[0];
};

/* iOS reads cards at AVSpeechUtterance rate 0.38 against a default of 0.5 —
   noticeably slower than normal speech, so a learner can follow each sound.
   0.8 is the same feel on the Web Speech scale, where 1 is normal. */
const CARD_RATE = 0.8;

export const isSpeechSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Speak `text` in `lang` (e.g. 'en-US' for the word, 'uk-UA' for the
    translation — matching iOS), cancelling anything in progress. */
export const speak = (text: string, lang = 'en-US'): void => {
  if (!isSpeechSupported() || !text.trim()) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  const voice = pickVoice(lang);
  if (voice) utterance.voice = voice;
  utterance.rate = CARD_RATE;
  utterance.pitch = 1.02;
  window.speechSynthesis.speak(utterance);
};

export interface SpokenPart {
  text: string;
  lang: string;
}

/** Speaks the parts one after another — the card row reads the word, then its
    translation (iOS `speakWordAndTranslation`).

    `speak()` cannot be called twice in a row for this: it cancels whatever is
    in progress, so the second call would cut the first off mid-word. Each part
    here waits for the previous one's `end` event, and only the first call
    cancels, so pressing the button again interrupts cleanly. */
let sequenceToken = 0;

export const speakSequence = (parts: SpokenPart[]): void => {
  if (!isSpeechSupported()) return;
  const queue = parts.filter((part) => part.text.trim().length > 0);
  if (queue.length === 0) return;

  /* Cancelling raises `error` on whatever is mid-sentence, which would
     otherwise advance the OLD queue while the new one is already speaking.
     The token makes a superseded sequence stop dead. */
  const token = ++sequenceToken;
  window.speechSynthesis.cancel();

  const speakAt = (index: number) => {
    if (token !== sequenceToken) return;
    const part = queue[index];
    if (!part) return;
    const utterance = new SpeechSynthesisUtterance(part.text);
    utterance.lang = part.lang;
    const voice = pickVoice(part.lang);
    if (voice) utterance.voice = voice;
    utterance.rate = CARD_RATE;
    utterance.pitch = 1.02;
    /* `error` fires when a voice is missing or the utterance is cancelled;
       moving on regardless means one silent part never strands the rest. */
    utterance.onend = () => speakAt(index + 1);
    utterance.onerror = () => speakAt(index + 1);
    window.speechSynthesis.speak(utterance);
  };

  speakAt(0);
};

/* --- Listening TTS (Phase 6) — long-form speech with voice-type and rate
   control, pause/resume/stop. Web port of AVFoundationListeningSpeechService;
   gender picking uses the iOS name-hint lists since the Web Speech API has no
   gender attribute. --- */

const MALE_HINTS = ['daniel', 'aaron', 'fred', 'tom', 'alex', 'rishi', 'jacques', 'martin', 'nathan', 'lee', 'male', 'david', 'mark'];
const FEMALE_HINTS = ['samantha', 'karen', 'moira', 'tessa', 'allison', 'ava', 'zira', 'fiona', 'martha', 'victoria', 'female', 'susan', 'hazel'];

export type SpeechVoiceType = 'default' | 'female' | 'male';

const pickListeningVoice = (
  lang: string,
  voiceType: SpeechVoiceType,
): SpeechSynthesisVoice | undefined => {
  const voices = window.speechSynthesis.getVoices();
  const prefix = lang.split('-')[0];
  const matching = voices.filter((v) => v.lang === lang || v.lang.startsWith(prefix));
  if (matching.length === 0) return undefined;
  if (voiceType !== 'default') {
    const hints = voiceType === 'male' ? MALE_HINTS : FEMALE_HINTS;
    const byHint = matching.find((v) =>
      hints.some((hint) => v.name.toLowerCase().includes(hint)),
    );
    if (byHint) return byHint;
  }
  return matching.find((v) => v.lang === lang) ?? matching[0];
};

export interface ListeningSpeechOptions {
  locale: string;
  rate: number;
  voiceType: SpeechVoiceType;
  onStart?: () => void;
  onEnd?: () => void;
}

/** Speak long-form text with rate/voice control. `onEnd` fires only on
    natural completion — not when stopped (iOS didCancel parity). */
export const speakListening = (text: string, options: ListeningSpeechOptions): void => {
  if (!isSpeechSupported()) {
    options.onEnd?.();
    return;
  }
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    options.onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = options.locale;
  const voice = pickListeningVoice(options.locale, options.voiceType);
  if (voice) utterance.voice = voice;
  utterance.rate = 0.9 * options.rate;
  utterance.pitch = 1.0;
  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  /* onerror covers cancel() in some browsers — intentionally NOT wired to
     onEnd so user-stops don't count as completion. */
  window.speechSynthesis.speak(utterance);
};

export const pauseListeningSpeech = (): void => {
  if (isSpeechSupported()) window.speechSynthesis.pause();
};

export const resumeListeningSpeech = (): void => {
  if (isSpeechSupported()) window.speechSynthesis.resume();
};

export const stopListeningSpeech = (): void => {
  if (isSpeechSupported()) window.speechSynthesis.cancel();
};
