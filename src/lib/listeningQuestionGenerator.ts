/* Local listening-question generator — web port of
   LocalListeningQuestionGenerator.swift. Fully offline; language/level are
   accepted by iOS but ignored, so the web omits them. Build order mainIdea →
   details → vocabulary → trueFalse; per-type caps 1/4/4/5; dedup by prompt;
   forced mainIdea fallback. Main idea, true/false and the stopwords are
   iOS-verbatim; details and vocabulary are web-only (see makeDetail). */
import type { ListeningQuestion, ListeningQuestionType } from '@/lib/listeningTypes';
import { LISTENING_QUESTION_TYPES } from '@/lib/listeningTypes';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'were', 'was', 'are',
  'but', 'not', 'you', 'your', 'they', 'them', 'their', 'what', 'when', 'where', 'which',
  'has', 'had', 'his', 'her', 'its', 'our', 'out', 'who', 'she', 'him', 'all', 'can',
]);

const meaningfulWords = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

const clip = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

const capitalize = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

const sentencesFrom = (text: string): string[] => {
  const parts: string[] = [];
  let current = '';
  for (const ch of text) {
    current += ch;
    if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
      const cleaned = current.trim();
      if (cleaned.length >= 8) parts.push(cleaned);
      current = '';
    }
  }
  const tail = current.trim();
  if (tail.length >= 8) parts.push(tail);
  if (parts.length > 0) return parts;
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 8);
};

/** Shuffle + dedupe options, returning the correct answer's new index. */
const shuffleOptions = (options: string[], correct: string): { options: string[]; correctIndex: number } => {
  const seen = new Set<string>();
  const deduped = options.filter((o) => {
    const key = o.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  for (let i = deduped.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deduped[i], deduped[j]] = [deduped[j], deduped[i]];
  }
  let index = deduped.findIndex((o) => o.toLowerCase() === correct.toLowerCase());
  if (index < 0) {
    deduped.unshift(correct);
    index = 0;
  }
  return { options: deduped, correctIndex: index };
};

const question = (
  type: ListeningQuestionType,
  prompt: string,
  options: string[],
  correct: string,
  explanation?: string,
): ListeningQuestion => {
  const shuffled = shuffleOptions(options, correct);
  return {
    id: crypto.randomUUID(),
    prompt,
    options: shuffled.options,
    correctIndex: shuffled.correctIndex,
    type,
    explanation,
  };
};

const MAIN_IDEA_FILLERS = [
  'The passage has no clear topic.',
  'The passage is only a list of dates.',
  'The passage describes a different subject entirely.',
];

const makeMainIdea = (sentences: string[]): ListeningQuestion | null => {
  const lead = sentences[0];
  if (!lead) return null;
  /* All options cut to the same length: a longer right answer next to
     shortened ones gave it away. */
  const correct = clip(lead, 120);
  const options = [correct];
  for (const s of sentences.slice(1, 3)) options.push(clip(s, 120));
  let fillerIndex = 0;
  while (options.length < 4) {
    options.push(MAIN_IDEA_FILLERS[Math.min(fillerIndex, MAIN_IDEA_FILLERS.length - 1)]);
    fillerIndex += 1;
  }
  return question(
    'mainIdea',
    'What is the passage mainly about?',
    options,
    correct,
    'This matches the opening, which states the main idea.',
  );
};

/* Details and vocabulary used to ask "Which statement is mentioned in the
   passage?" and "Which of these words was used in the passage?" with the
   wrong options taken from the same passage — so every option was in fact
   mentioned, and a learner who picked another true one was marked wrong (QA).
   Options that are truly absent from a text need a word list or an AI in each
   of 30 languages; instead each question is now tied to one sentence, where
   the other options, though from the passage, are plainly not what was said
   there. Still fully offline and language-blind. */

const words = (sentence: string): string[] => sentence.split(/\s+/).filter(Boolean);

/** A sentence split near its middle: what is shown, and how it goes on. */
const splitSentence = (sentence: string): { start: string; end: string } | null => {
  const parts = words(sentence);
  if (parts.length < 6) return null;
  const at = Math.ceil(parts.length / 2);
  return { start: parts.slice(0, at).join(' '), end: parts.slice(at).join(' ') };
};

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const makeDetail = (sentence: string, sentences: string[]): ListeningQuestion | null => {
  if (sentence.length < 20) return null;
  const split = splitSentence(sentence);
  if (!split) return null;
  const correct = clip(split.end, 90);
  const options = [correct];
  for (const other of sentences) {
    if (options.length >= 4) break;
    if (other === sentence) continue;
    const ending = splitSentence(other)?.end;
    if (!ending) continue;
    const clipped = clip(ending, 90);
    if (!options.some((o) => sameText(o, clipped))) options.push(clipped);
  }
  /* No other sentence to borrow an ending from: nothing to choose between. */
  if (options.length < 2) return null;
  return question(
    'details',
    `How does this sentence end: “${clip(split.start, 100)} …”?`,
    options,
    correct,
    'This is how the sentence ends in the passage.',
  );
};

/** The sentence with every whole-word use of `word` blanked out. */
const blankOut = (sentence: string, word: string): string => {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return sentence.replace(new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, 'giu'), '____');
};

/** Clipped around the gap, so a long sentence never loses it. */
const clipAroundGap = (text: string, max: number): string => {
  if (text.length <= max) return text;
  const gap = text.indexOf('____');
  const start = Math.max(0, Math.min(gap - Math.floor(max / 2), text.length - max));
  const end = start + max;
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
};

const makeVocabulary = (sentence: string, allText: string): ListeningQuestion | null => {
  const inSentence = new Set(meaningfulWords(sentence));
  const candidates = [...inSentence].filter((w) => w.length >= 6);
  if (candidates.length === 0) return null;
  const target = candidates.reduce((a, b) => (b.length > a.length ? b : a));
  const gapped = blankOut(sentence, target);
  if (!gapped.includes('____')) return null;
  const display = capitalize(target);
  const options = [display];
  for (const w of meaningfulWords(allText)) {
    if (options.length >= 4) break;
    /* A word that is in this sentence anyway could be the one that fits. */
    if (inSentence.has(w) || w.length < 5) continue;
    const cap = capitalize(w);
    if (!options.some((o) => o.toLowerCase() === cap.toLowerCase())) options.push(cap);
  }
  if (options.length < 2) return null;
  return question(
    'vocabulary',
    `Which word fills the gap: “${clipAroundGap(gapped, 140)}”?`,
    options,
    display,
    `The passage says “${display}” here.`,
  );
};

const makeTrueFalse = (sentence: string, preferTrue: boolean): ListeningQuestion | null => {
  const words = meaningfulWords(sentence);
  if (words.length < 4) return null;
  if (preferTrue) {
    return {
      id: crypto.randomUUID(),
      prompt: `True or false: ${clip(sentence, 140)}`,
      options: ['True', 'False'],
      correctIndex: 0,
      type: 'trueFalse',
      explanation: 'This statement matches the passage.',
    };
  }
  const target = words.find((w) => w.length >= 5);
  if (!target) return null;
  const idx = sentence.toLowerCase().indexOf(target.toLowerCase());
  if (idx < 0) return null;
  const altered = sentence.slice(0, idx) + 'never' + sentence.slice(idx + target.length);
  if (altered === sentence) return null;
  return {
    id: crypto.randomUUID(),
    prompt: `True or false: ${clip(altered, 140)}`,
    options: ['True', 'False'],
    correctIndex: 1,
    type: 'trueFalse',
    explanation: 'This altered statement does not match the passage.',
  };
};

export const generateListeningQuestions = (params: {
  text: string;
  types: ListeningQuestionType[];
  count: number;
}): ListeningQuestion[] => {
  const enabled = new Set(params.types.length > 0 ? params.types : LISTENING_QUESTION_TYPES);
  const maxQuestions = Math.max(1, params.count);
  const sentences = sentencesFrom(params.text);
  if (sentences.length === 0) return [];

  const present = (q: ListeningQuestion | null): q is ListeningQuestion => q !== null;
  /* Candidates per type, in the iOS build order and caps (1/4/4/5). */
  const pools: ListeningQuestion[][] = [];
  if (enabled.has('mainIdea')) pools.push([makeMainIdea(sentences)].filter(present));
  if (enabled.has('details')) {
    pools.push(sentences.slice(1, 5).map((s) => makeDetail(s, sentences)).filter(present));
  }
  if (enabled.has('vocabulary')) {
    pools.push(sentences.slice(0, 4).map((s) => makeVocabulary(s, params.text)).filter(present));
  }
  if (enabled.has('trueFalse')) {
    pools.push(sentences.slice(0, 5).map((s, i) => makeTrueFalse(s, i % 2 === 0)).filter(present));
  }

  /* One of each type in turn, so a short quiz still mixes them. (The prompts
     used to be the same for every detail or word question, so dedup-by-prompt
     quietly allowed only one of each; now each names its own sentence.) The
     result stays grouped by type, in build order. */
  const picked: ListeningQuestion[][] = pools.map(() => []);
  const usedPrompts = new Set<string>();
  let total = 0;
  const longest = Math.max(0, ...pools.map((p) => p.length));
  for (let round = 0; round < longest && total < maxQuestions; round += 1) {
    pools.forEach((pool, i) => {
      const q = pool[round];
      if (!q || total >= maxQuestions || usedPrompts.has(q.prompt)) return;
      usedPrompts.add(q.prompt);
      picked[i].push(q);
      total += 1;
    });
  }

  const questions = picked.flat();
  if (questions.length === 0) {
    const fallback = makeMainIdea(sentences);
    return fallback ? [fallback] : [];
  }
  return questions;
};
