import { describe, expect, it } from 'vitest';

import { emptyCard, emptyDraft, validateCreateSet, validateSetInfo } from './createSetValidation';

const draftWith = (over: Partial<ReturnType<typeof emptyDraft>>) => ({ ...emptyDraft(), ...over });

const card = (word: string, translation: string, example = '') => ({
  ...emptyCard(),
  word,
  translation,
  example,
});

describe('validateCreateSet', () => {
  it('requires a title', () => {
    const d = draftWith({ title: '  ', cards: [card('a', 'b')] });
    expect(validateCreateSet(d).errorKey).toBe('createSet.error.emptyTitle');
  });

  it('rejects a title over 150 chars', () => {
    const d = draftWith({ title: 'x'.repeat(151), cards: [card('a', 'b')] });
    expect(validateCreateSet(d).errorKey).toBe('createSet.error.titleTooLong');
  });

  it('rejects a description over 200 chars', () => {
    const d = draftWith({ title: 'T', description: 'y'.repeat(201), cards: [card('a', 'b')] });
    expect(validateCreateSet(d).errorKey).toBe('createSet.error.descTooLong');
  });

  it('requires at least one card with word + translation', () => {
    const d = draftWith({ title: 'T', cards: [card('', '')] });
    expect(validateCreateSet(d).errorKey).toBe('createSet.error.noValidCards');
  });

  it('refuses to save while a card has only a word, a translation or an example', () => {
    for (const half of [card('snow', ''), card('', 'nieve'), card('', '', 'It snows.')]) {
      const d = draftWith({ title: 'T', cards: [card('a', 'b'), half] });
      expect(validateCreateSet(d).errorKey).toBe('createSet.error.incompleteCards');
    }
  });

  it('rejects an example over 150 chars', () => {
    const d = draftWith({ title: 'T', cards: [card('a', 'b', 'z'.repeat(151))] });
    expect(validateCreateSet(d).errorKey).toBe('createSet.error.exampleTooLong');
  });

  it('accepts a valid draft and returns only the valid cards', () => {
    const d = draftWith({ title: 'T', cards: [card('a', 'b'), card('', ''), card('c', 'd')] });
    const result = validateCreateSet(d);
    expect(result.errorKey).toBeNull();
    expect(result.validCards).toHaveLength(2);
  });
});

describe('validateSetInfo', () => {
  /* The edit screen never sees the cards, so only title and description count. */
  it('applies the title and description rules without asking for cards', () => {
    const base = { ...emptyDraft(), title: 'T', cards: [] };
    expect(validateSetInfo(base)).toBeNull();
    expect(validateSetInfo({ ...base, title: ' ' })).toBe('createSet.error.emptyTitle');
    expect(validateSetInfo({ ...base, title: 'x'.repeat(151) })).toBe(
      'createSet.error.titleTooLong',
    );
    expect(validateSetInfo({ ...base, description: 'y'.repeat(201) })).toBe(
      'createSet.error.descTooLong',
    );
  });
});
