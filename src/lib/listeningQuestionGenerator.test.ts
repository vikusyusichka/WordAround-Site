import { describe, expect, it } from 'vitest';

import { generateListeningQuestions } from './listeningQuestionGenerator';

const TEXT =
  'The lighthouse guided sailors safely along the dangerous coastline every night. ' +
  'Marta climbed the spiral staircase carrying her small lantern upstairs. ' +
  'The powerful beam swept across the darkened water toward the horizon. ' +
  'Fishermen trusted the ancient tower during every violent storm. ' +
  'The village celebrated the keeper with fresh bread every morning.';

describe('generateListeningQuestions', () => {
  it('empty text → no questions', () => {
    expect(generateListeningQuestions({ text: '', types: [], count: 5 })).toEqual([]);
  });

  it('mainIdea: 1 question, iOS prompt, correct = lead sentence', () => {
    const qs = generateListeningQuestions({ text: TEXT, types: ['mainIdea'], count: 5 });
    expect(qs).toHaveLength(1);
    expect(qs[0].prompt).toBe('What is the passage mainly about?');
    expect(qs[0].options).toHaveLength(4);
    expect(qs[0].options[qs[0].correctIndex]).toContain('lighthouse guided sailors');
  });

  it('details: up to 4 from sentences 2-5', () => {
    const qs = generateListeningQuestions({ text: TEXT, types: ['details'], count: 8 });
    expect(qs.length).toBeGreaterThan(1);
    expect(qs.length).toBeLessThanOrEqual(4);
    expect(qs[0].prompt).toBe('How does this sentence end: “Marta climbed the spiral staircase …”?');
    expect(qs[0].options[qs[0].correctIndex]).toBe('carrying her small lantern upstairs.');
  });

  it('vocabulary: longest ≥6-char word, capitalized, blanked out of its sentence', () => {
    const qs = generateListeningQuestions({ text: TEXT, types: ['vocabulary'], count: 8 });
    expect(qs.length).toBeGreaterThan(0);
    const correct = qs[0].options[qs[0].correctIndex];
    expect(correct).toBe('Lighthouse');
    expect(qs[0].prompt).toBe(
      'Which word fills the gap: “The ____ guided sailors safely along the dangerous coastline every night.”?',
    );
  });

  /* QA: every option of "Which statement is mentioned" / "Which of these words
     was used" was in the passage, so a true answer could be marked wrong. */
  describe('only one option fits what was said', () => {
    const QA_TEXT =
      'The town library opens at eight every morning. ' +
      'It has a quiet reading room for students. ' +
      'Ana goes there every Saturday to meet her friends.';
    const passage = QA_TEXT.toLowerCase();
    const all = () => generateListeningQuestions({ text: QA_TEXT, types: [], count: 8 });

    it('details: only the right ending makes a sentence of the passage', () => {
      const details = all().filter((q) => q.type === 'details');
      expect(details.length).toBeGreaterThan(0);
      for (const q of details) {
        const start = q.prompt.match(/“(.*) …”/)?.[1] ?? '';
        const fits = q.options.map((o) => passage.includes(`${start} ${o}`.toLowerCase()));
        expect(fits.filter(Boolean)).toHaveLength(1);
        expect(fits[q.correctIndex]).toBe(true);
      }
    });

    it('vocabulary: only the right word fills the gap as the passage has it', () => {
      const vocab = all().filter((q) => q.type === 'vocabulary');
      expect(vocab.length).toBeGreaterThan(0);
      for (const q of vocab) {
        const gapped = q.prompt.match(/“(.*)”/)?.[1] ?? '';
        const fits = q.options.map((o) => passage.includes(gapped.replace('____', o).toLowerCase()));
        expect(fits.filter(Boolean)).toHaveLength(1);
        expect(fits[q.correctIndex]).toBe(true);
      }
    });

    it('the Ana sentence, asked about, counts', () => {
      const q = all().find((x) => x.type === 'details' && x.prompt.includes('Ana goes there'));
      expect(q?.options[q.correctIndex]).toBe('to meet her friends.');
    });
  });

  it('mixes the types in a short quiz', () => {
    const qs = generateListeningQuestions({ text: TEXT, types: [], count: 5 });
    expect(new Set(qs.map((q) => q.type))).toEqual(new Set(['mainIdea', 'details', 'vocabulary', 'trueFalse']));
  });

  it('main idea options are cut to the same length', () => {
    const long = `${'A very long opening sentence about the old lighthouse keeper '.repeat(3)}. ${'And a second long sentence that goes on about the harbour '.repeat(3)}. ${'Then a third rather long sentence about the stormy sea '.repeat(3)}.`;
    const [q] = generateListeningQuestions({ text: long, types: ['mainIdea'], count: 1 });
    /* The three sentences, not the short filler that tops the list up. */
    const fromPassage = q.options.filter((o) => o.endsWith('…'));
    expect(fromPassage).toHaveLength(3);
    expect(new Set(fromPassage.map((o) => o.length)).size).toBe(1);
  });

  it('trueFalse alternates True (even) / never-swap False (odd)', () => {
    const qs = generateListeningQuestions({ text: TEXT, types: ['trueFalse'], count: 8 });
    const truths = qs.filter((q) => q.correctIndex === 0);
    const falses = qs.filter((q) => q.correctIndex === 1);
    expect(truths.length).toBeGreaterThan(0);
    expect(falses.length).toBeGreaterThan(0);
    expect(falses[0].prompt).toContain('never');
    expect(qs.every((q) => q.options.join() === 'True,False')).toBe(true);
  });

  it('caps at count and dedups prompts; empty types → all types', () => {
    const qs = generateListeningQuestions({ text: TEXT, types: [], count: 5 });
    expect(qs.length).toBeLessThanOrEqual(5);
    const prompts = qs.map((q) => q.prompt);
    expect(new Set(prompts).size).toBe(prompts.length);
  });

  it('forces a mainIdea question when nothing else produced', () => {
    const short = 'One good sentence lives here.';
    const qs = generateListeningQuestions({ text: short, types: ['details'], count: 5 });
    expect(qs.length).toBe(1);
    expect(qs[0].type).toBe('mainIdea');
  });
});
