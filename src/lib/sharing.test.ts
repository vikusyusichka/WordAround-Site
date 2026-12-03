import { describe, expect, it } from 'vitest';

import {
  buildSearchTokens,
  isSharedVisibility,
  matchesSearch,
  privacyLabelFor,
  searchTokenForQuery,
  sharePath,
  shareUrl,
} from './sharing';

describe('visibility', () => {
  it('only link and public publish a copy', () => {
    expect(isSharedVisibility('link')).toBe(true);
    expect(isSharedVisibility('public')).toBe(true);
    expect(isSharedVisibility('private')).toBe(false);
    expect(isSharedVisibility('Public')).toBe(false);
    expect(isSharedVisibility(undefined)).toBe(false);
  });

  it('maps to the iOS privacy label, which has no "by link"', () => {
    expect(privacyLabelFor('public')).toBe('Public');
    expect(privacyLabelFor('link')).toBe('Private');
    expect(privacyLabelFor('private')).toBe('Private');
  });

  it('builds share paths and urls', () => {
    expect(sharePath('s', 'abc-1')).toBe('/s/abc-1');
    expect(shareUrl('f', 'x', 'https://wordaround.app')).toBe('https://wordaround.app/f/x');
    expect(sharePath('t', 'a/b')).toBe('/t/a%2Fb');
  });
});

describe('search tokens', () => {
  it('stores every beginning of every word from two letters', () => {
    const tokens = buildSearchTokens('Spanish verbs');
    expect(tokens).toEqual(
      expect.arrayContaining(['sp', 'spa', 'spanish', 've', 'verbs']),
    );
    expect(tokens).not.toContain('s');
  });

  it('ignores case, accents and punctuation', () => {
    const tokens = buildSearchTokens('Café — Déjà vu!');
    expect(tokens).toEqual(expect.arrayContaining(['cafe', 'deja', 'vu']));
  });

  it('handles Cyrillic', () => {
    const tokens = buildSearchTokens('Англійські дієслова');
    expect(tokens).toEqual(expect.arrayContaining(['ан', 'англійські', 'дієслова']));
  });

  it('dedupes and caps long words', () => {
    const tokens = buildSearchTokens('abc abc', 'a'.repeat(40));
    expect(tokens.filter((t) => t === 'abc')).toHaveLength(1);
    expect(Math.max(...tokens.map((t) => t.length))).toBeLessThanOrEqual(15);
  });

  it('queries with the longest word, matched the same way it was stored', () => {
    expect(searchTokenForQuery('  the Spánish  ')).toBe('spanish');
    expect(searchTokenForQuery('a')).toBeNull();
    expect(searchTokenForQuery('')).toBeNull();
    const stored = buildSearchTokens('Spanish verbs for travel');
    expect(stored).toContain(searchTokenForQuery('spani tra'));
  });

  it('matchesSearch needs every typed word to start a word of the title', () => {
    expect(matchesSearch('Spanish verbs for travel', 'span trav')).toBe(true);
    expect(matchesSearch('Spanish verbs for travel', 'span food')).toBe(false);
    expect(matchesSearch('Anything', '')).toBe(true);
  });
});
