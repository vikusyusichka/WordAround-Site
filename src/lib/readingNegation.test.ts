import { describe, expect, it } from 'vitest';

import { negateEnglish } from './readingNegation';

describe('negateEnglish', () => {
  /* QA: "We never fresh apples…", "On our way home we never by the library." */
  it('keeps the QA sentences grammatical', () => {
    expect(negateEnglish('We bought fresh apples and a loaf of bread.')).toBe(
      'We did not buy fresh apples and a loaf of bread.',
    );
    expect(negateEnglish('On our way home we stopped by the library.')).toBe(
      'On our way home we never stopped by the library.',
    );
    expect(negateEnglish('This morning I walked to the local market with my sister.')).toBe(
      'This morning I never walked to the local market with my sister.',
    );
  });

  it('negates a helping verb', () => {
    expect(negateEnglish('The market was busy and loud.')).toBe('The market was not busy and loud.');
    expect(negateEnglish('Children can swim in the lake.')).toBe('Children cannot swim in the lake.');
    expect(negateEnglish('They have finished the work.')).toBe('They have not finished the work.');
  });

  it('negates the present after a pronoun', () => {
    expect(negateEnglish('She usually watches films at home.')).toBe('She usually does not watch films at home.');
    expect(negateEnglish('We live near the river.')).toBe('We do not live near the river.');
  });

  it('passes over describing words and names', () => {
    expect(negateEnglish('The tired dog slept by the fire.')).toBe('The tired dog did not sleep by the fire.');
    expect(negateEnglish('In May the garden opened again.')).toBe('In May the garden never opened again.');
  });

  it('gives nothing when it cannot negate well', () => {
    expect(negateEnglish('We did not go out.')).toBeNull();
    expect(negateEnglish('Where did they go?')).toBeNull();
    expect(negateEnglish('Fresh bread every morning.')).toBeNull();
    expect(negateEnglish('Por la mañana caminé al mercado.')).toBeNull();
  });
});
