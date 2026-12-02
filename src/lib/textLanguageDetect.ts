/* A small offline guess at which language a text (or a list of flashcard
   terms) is written in. It only has to be good enough to pre-select a chip the
   learner can still change, so it is a scorer over writing system, letters
   only one language uses, and very common words — no dependency, no network.
   Returns null when nothing points clearly anywhere. */

type Scores = Map<string, number>;

const add = (scores: Scores, id: string, points: number) =>
  scores.set(id, (scores.get(id) ?? 0) + points);

/* Frequent short words (articles, pronouns, prepositions, "is"/"and"). A set
   like "yo, tú, él, nosotros" is all pronouns, so pronouns matter as much as
   function words. */
const COMMON_WORDS: Record<string, string[]> = {
  english: ['the', 'and', 'is', 'are', 'of', 'to', 'in', 'it', 'you', 'he', 'she', 'we', 'they', 'with', 'this', 'that', 'was', 'have', 'i', 'my'],
  spanish: ['el', 'la', 'los', 'las', 'y', 'es', 'de', 'que', 'en', 'un', 'una', 'yo', 'tú', 'él', 'ella', 'nosotros', 'vosotros', 'ellos', 'usted', 'está', 'por', 'con', 'para', 'muy', 'pero', 'hola'],
  french: ['le', 'la', 'les', 'et', 'est', 'de', 'des', 'un', 'une', 'je', 'tu', 'il', 'elle', 'nous', 'vous', 'ils', 'avec', 'pour', 'dans', 'pas', 'que', 'ce', 'du', 'au'],
  german: ['der', 'die', 'das', 'und', 'ist', 'ich', 'du', 'er', 'sie', 'wir', 'ihr', 'nicht', 'mit', 'ein', 'eine', 'zu', 'den', 'dem', 'auf', 'für', 'auch'],
  italian: ['il', 'lo', 'gli', 'le', 'e', 'è', 'di', 'che', 'un', 'una', 'io', 'tu', 'lui', 'lei', 'noi', 'voi', 'loro', 'non', 'con', 'per', 'sono', 'della'],
  portuguese: ['o', 'a', 'os', 'as', 'e', 'é', 'de', 'que', 'um', 'uma', 'eu', 'tu', 'ele', 'ela', 'nós', 'vocês', 'eles', 'não', 'com', 'para', 'você', 'muito', 'do', 'da'],
  dutch: ['de', 'het', 'een', 'en', 'is', 'ik', 'jij', 'je', 'hij', 'zij', 'wij', 'we', 'niet', 'van', 'met', 'op', 'dat', 'zijn', 'voor'],
  polish: ['i', 'w', 'na', 'jest', 'nie', 'się', 'to', 'ja', 'ty', 'on', 'ona', 'my', 'wy', 'oni', 'że', 'z', 'do', 'jak', 'co'],
  czech: ['a', 'je', 'v', 'na', 'se', 'to', 'já', 'ty', 'on', 'ona', 'my', 'vy', 'oni', 'že', 's', 'do', 'jak', 'co', 'není'],
  turkish: ['ve', 'bir', 'bu', 'ben', 'sen', 'o', 'biz', 'siz', 'onlar', 'değil', 'için', 'ile', 'çok', 'ne', 'var'],
  swedish: ['och', 'är', 'att', 'det', 'en', 'ett', 'jag', 'du', 'han', 'hon', 'vi', 'ni', 'de', 'inte', 'med', 'på', 'som'],
  danish: ['og', 'er', 'at', 'det', 'en', 'et', 'jeg', 'du', 'han', 'hun', 'vi', 'i', 'de', 'ikke', 'med', 'på', 'som'],
  norwegian: ['og', 'er', 'å', 'det', 'en', 'et', 'jeg', 'du', 'han', 'hun', 'vi', 'dere', 'de', 'ikke', 'med', 'på', 'som'],
  finnish: ['ja', 'on', 'ei', 'minä', 'sinä', 'hän', 'me', 'te', 'he', 'se', 'että', 'kanssa', 'mutta', 'olen'],
  romanian: ['și', 'este', 'în', 'de', 'la', 'un', 'o', 'eu', 'tu', 'el', 'ea', 'noi', 'voi', 'ei', 'nu', 'cu', 'pentru'],
  hungarian: ['a', 'az', 'és', 'egy', 'van', 'nem', 'én', 'te', 'ő', 'mi', 'ti', 'ők', 'hogy', 'is', 'meg'],
  catalan: ['el', 'la', 'els', 'les', 'i', 'és', 'de', 'que', 'un', 'una', 'jo', 'tu', 'ell', 'ella', 'nosaltres', 'amb', 'per', 'molt'],
  croatian: ['i', 'je', 'u', 'na', 'se', 'da', 'ja', 'ti', 'on', 'ona', 'mi', 'vi', 'oni', 'nije', 's', 'za'],
  slovenian: ['in', 'je', 'v', 'na', 'se', 'da', 'jaz', 'ti', 'on', 'ona', 'mi', 'vi', 'oni', 'ni', 'z', 'za'],
  ukrainian: ['і', 'й', 'та', 'не', 'на', 'що', 'я', 'ти', 'він', 'вона', 'ми', 'ви', 'вони', 'це', 'з', 'до', 'як'],
  russian: ['и', 'не', 'на', 'что', 'я', 'ты', 'он', 'она', 'мы', 'вы', 'они', 'это', 'с', 'в', 'как', 'был'],
  bulgarian: ['и', 'не', 'на', 'че', 'аз', 'ти', 'той', 'тя', 'ние', 'вие', 'те', 'това', 'с', 'в', 'как', 'е'],
};

/* Letters that, inside the Latin or Cyrillic alphabet, belong to one or a few
   languages. Each hit adds weight. */
const LETTER_HINTS: { pattern: RegExp; ids: string[]; weight: number }[] = [
  { pattern: /[ñ¿¡]/g, ids: ['spanish'], weight: 3 },
  { pattern: /[ãõ]/g, ids: ['portuguese'], weight: 3 },
  { pattern: /[ç]/g, ids: ['french', 'portuguese', 'catalan', 'turkish'], weight: 1 },
  { pattern: /[œæ]/g, ids: ['french', 'danish', 'norwegian'], weight: 1 },
  { pattern: /[êèëîïûù]/g, ids: ['french'], weight: 1 },
  { pattern: /[ß]/g, ids: ['german'], weight: 3 },
  { pattern: /[äöü]/g, ids: ['german', 'swedish', 'finnish', 'hungarian', 'turkish', 'estonian'], weight: 1 },
  { pattern: /[ąęłńśźż]/g, ids: ['polish'], weight: 3 },
  { pattern: /[ěřůť]/g, ids: ['czech', 'slovak'], weight: 3 },
  { pattern: /[ğışİ]/g, ids: ['turkish'], weight: 3 },
  { pattern: /[åø]/g, ids: ['swedish', 'danish', 'norwegian'], weight: 2 },
  { pattern: /[őű]/g, ids: ['hungarian'], weight: 3 },
  { pattern: /[ăâșțî]/g, ids: ['romanian'], weight: 2 },
  { pattern: /[đ]/g, ids: ['croatian', 'serbian'], weight: 3 },
  { pattern: /[ŝĉĝĥĵŭ]/g, ids: ['esperanto'], weight: 3 },
  { pattern: /[āēīūķļņģ]/g, ids: ['latvian'], weight: 3 },
  { pattern: /[ąčęėįšųūž]/g, ids: ['lithuanian'], weight: 1 },
  { pattern: /[õ]/g, ids: ['estonian'], weight: 1 },
  { pattern: /[іїєґ]/g, ids: ['ukrainian'], weight: 3 },
  { pattern: /[ыэё]/g, ids: ['russian'], weight: 3 },
  { pattern: /[ъ]/g, ids: ['russian', 'bulgarian'], weight: 1 },
  { pattern: /[щ]/g, ids: ['russian', 'ukrainian', 'bulgarian'], weight: 0.5 },
  { pattern: /[ђћџљњј]/g, ids: ['serbian'], weight: 3 },
];

const CYRILLIC_IDS = new Set(['ukrainian', 'russian', 'bulgarian', 'serbian']);

const count = (text: string, re: RegExp): number => text.match(re)?.length ?? 0;

export const detectTextLanguage = (input: string): string | null => {
  const text = input.toLowerCase();
  const letters = count(text, /\p{L}/gu);
  if (letters < 2) return null;

  if (count(text, /\p{Script=Greek}/gu) / letters > 0.4) return 'greek';
  const isCyrillic = count(text, /\p{Script=Cyrillic}/gu) / letters > 0.4;

  const scores: Scores = new Map();
  for (const hint of LETTER_HINTS) {
    const hits = count(text, hint.pattern);
    if (hits === 0) continue;
    for (const id of hint.ids) add(scores, id, hits * hint.weight);
  }

  const words = text.split(/[^\p{L}']+/u).filter((w) => w.length > 0);
  for (const [id, list] of Object.entries(COMMON_WORDS)) {
    const set = new Set(list);
    const hits = words.filter((w) => set.has(w)).length;
    if (hits > 0) add(scores, id, hits * 2);
  }

  let best: string | null = null;
  let bestScore = 0;
  for (const [id, score] of scores) {
    if (CYRILLIC_IDS.has(id) !== isCyrillic) continue;
    if (score > bestScore) {
      best = id;
      bestScore = score;
    }
  }
  if (best) return best;
  if (isCyrillic) return 'russian';
  /* Plain Latin text with no tell at all is most often English. */
  return words.length >= 8 ? 'english' : null;
};
