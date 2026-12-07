/* A false statement from a true English sentence, for Reading's True / False
   questions: the sentence's verb negated, so it still reads as English.

   Swapping the first long word for "never" (the iOS way) broke the grammar:
   "We bought fresh apples" came out as "We never fresh apples" (QA). Now the
   first verb is found and negated — "was" → "was not", "can" → "cannot",
   "bought" → "did not buy", "she walks" → "she does not walk", and a regular
   past "we stopped" → "we never stopped" (its base form can't be told for
   sure: guided / guide, visited / visit) — and when no
   verb can be found with confidence there is no false statement at all
   (null), rather than a broken one. English only: other languages have no
   verb found and get null. */

const AUX = new Set(['am', 'is', 'are', 'was', 'were', 'will', 'would', 'could', 'should', 'must', 'might', 'may']);

/** Common irregular past forms whose spelling isn't also a present form. */
const IRREGULAR_PAST: Record<string, string> = {
  ate: 'eat', became: 'become', began: 'begin', bought: 'buy', broke: 'break', brought: 'bring',
  built: 'build', came: 'come', caught: 'catch', chose: 'choose', did: 'do', drank: 'drink',
  drove: 'drive', fell: 'fall', felt: 'feel', flew: 'fly', forgot: 'forget', found: 'find',
  gave: 'give', got: 'get', grew: 'grow', had: 'have', heard: 'hear', held: 'hold', kept: 'keep',
  knew: 'know', led: 'lead', left: 'leave', lost: 'lose', made: 'make', meant: 'mean', met: 'meet',
  paid: 'pay', ran: 'run', rode: 'ride', said: 'say', sang: 'sing', sat: 'sit', saw: 'see',
  sent: 'send', slept: 'sleep', sold: 'sell', spent: 'spend', spoke: 'speak', stood: 'stand',
  swam: 'swim', swept: 'sweep', taught: 'teach', thought: 'think', threw: 'throw', told: 'tell',
  took: 'take', understood: 'understand', went: 'go', woke: 'wake', won: 'win', wore: 'wear',
  wrote: 'write',
};

/** Words after which the next word is a noun's describer, not a verb. */
const DETERMINERS = new Set([
  'the', 'a', 'an', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these',
  'those', 'some', 'any', 'every', 'each', 'no', 'very', 'so', 'too', 'more', 'most',
]);

const NEGATIONS = new Set(['not', 'never', 'no', 'nobody', 'nothing', 'nowhere', 'neither', 'nor']);

const SUBJECT_PLURAL = new Set(['i', 'we', 'you', 'they']);
const SUBJECT_SINGULAR = new Set(['he', 'she', 'it']);
/** May stand between a pronoun subject and its verb. */
const ADVERBS = new Set(['always', 'often', 'usually', 'sometimes', 'also', 'just', 'really', 'still', 'then', 'rarely', 'seldom']);
/** Follow a pronoun but are not verbs. */
const NOT_VERBS = new Set(['all', 'both', 'too', 'each', 'only', 'and', 'or', 'but', 'who', 'that', 'which']);

/** "walks" → "walk", "watches" → "watch", "studies" → "study", "has" → "have". */
const baseOfThirdPerson = (word: string): string | null => {
  if (word === 'has') return 'have';
  if (word === 'does') return 'do';
  if (word === 'goes') return 'go';
  if (!word.endsWith('s') || word.endsWith('ss')) return null;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (/(ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2);
  return word.slice(0, -1);
};

const isRegularPast = (word: string): boolean =>
  word.length >= 5 && word.endsWith('ed') && !word.endsWith('eed');

interface Token {
  text: string;
  lower: string;
  start: number;
  end: number;
}

/** The sentence with its verb negated, or null when that can't be done well. */
export const negateEnglish = (sentence: string): string | null => {
  const trimmed = sentence.trim();
  if (!trimmed || trimmed.endsWith('?')) return null;
  const tokens: Token[] = [...trimmed.matchAll(/[A-Za-z]+(?:'[A-Za-z]+)?/g)].map((m) => ({
    text: m[0],
    lower: m[0].toLowerCase(),
    start: m.index,
    end: m.index + m[0].length,
  }));
  /* Already negative: a double negative would be no clearer. */
  if (tokens.some((t) => NEGATIONS.has(t.lower) || t.lower.endsWith("n't"))) return null;

  const replace = (t: Token, words: string) => trimmed.slice(0, t.start) + words + trimmed.slice(t.end);

  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i]!;
    const prev = tokens[i - 1]!.lower;
    if (DETERMINERS.has(prev)) continue;
    /* A capital mid-sentence is a name ("May"), not a verb. */
    const isCapitalised = t.text[0] !== t.lower[0];

    if (AUX.has(t.lower) && !isCapitalised) {
      return replace(t, `${t.text} not`);
    }
    if (t.lower === 'can' && !isCapitalised) return replace(t, 'cannot');

    const next = tokens[i + 1]?.lower ?? '';
    if ((t.lower === 'had' || t.lower === 'has' || t.lower === 'have') && (next === 'been' || /(ed|en)$/.test(next))) {
      return replace(t, `${t.text} not`);
    }

    const irregular = IRREGULAR_PAST[t.lower];
    if (irregular && !isCapitalised) return replace(t, `did not ${irregular}`);
    if (isRegularPast(t.lower) && !isCapitalised) return replace(t, `never ${t.text}`);

    /* Present: the word after a pronoun subject (and any adverb) is its verb. */
    let j = i - 1;
    while (j > 0 && ADVERBS.has(tokens[j]!.lower)) j--;
    const subject = tokens[j]!.lower;
    if (isCapitalised || NOT_VERBS.has(t.lower) || ADVERBS.has(t.lower)) continue;
    if (SUBJECT_PLURAL.has(subject)) return replace(t, `do not ${t.lower}`);
    if (SUBJECT_SINGULAR.has(subject)) {
      const base = baseOfThirdPerson(t.lower);
      if (base) return replace(t, `does not ${base}`);
    }
  }
  return null;
};
