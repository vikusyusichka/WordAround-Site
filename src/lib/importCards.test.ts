import { describe, expect, it } from 'vitest';

import { defaultSeparators, parseImportedCards, type ImportSeparators } from './importCards';

const withSeparators = (patch: Partial<ImportSeparators>): ImportSeparators => ({
  ...defaultSeparators(),
  ...patch,
});

describe('parseImportedCards', () => {
  it('reads tab-separated rows split by newlines', () => {
    const text = 'gato\tcat\nperro\tdog';

    expect(parseImportedCards(text, defaultSeparators())).toEqual([
      { term: 'gato', definition: 'cat' },
      { term: 'perro', definition: 'dog' },
    ]);
  });

  it('reads comma / semicolon separators', () => {
    const text = 'gato,cat;perro,dog';
    const separators = withSeparators({ term: 'comma', card: 'semicolon' });

    expect(parseImportedCards(text, separators)).toEqual([
      { term: 'gato', definition: 'cat' },
      { term: 'perro', definition: 'dog' },
    ]);
  });

  it('accepts custom separators', () => {
    const text = 'gato=cat | perro=dog';
    const separators = withSeparators({
      term: 'custom',
      termCustom: '=',
      card: 'custom',
      cardCustom: '|',
    });

    expect(parseImportedCards(text, separators)).toEqual([
      { term: 'gato', definition: 'cat' },
      { term: 'perro', definition: 'dog' },
    ]);
  });

  it('splits on the FIRST term separator only, so definitions may contain it', () => {
    const text = 'gato,cat, tomcat';
    const separators = withSeparators({ term: 'comma' });

    expect(parseImportedCards(text, separators)).toEqual([
      { term: 'gato', definition: 'cat, tomcat' },
    ]);
  });

  it('keeps a row that has no definition and drops one that has no term', () => {
    const text = 'gato\nperro\tdog\n\t orphan';

    expect(parseImportedCards(text, defaultSeparators())).toEqual([
      { term: 'gato', definition: '' },
      { term: 'perro', definition: 'dog' },
    ]);
  });

  it('skips blank rows and trims surrounding whitespace', () => {
    const text = '  gato \t  cat  \n\n\n  perro\tdog\n';

    expect(parseImportedCards(text, defaultSeparators())).toEqual([
      { term: 'gato', definition: 'cat' },
      { term: 'perro', definition: 'dog' },
    ]);
  });

  it('normalises Windows line endings', () => {
    const text = 'gato\tcat\r\nperro\tdog';

    expect(parseImportedCards(text, defaultSeparators())).toEqual([
      { term: 'gato', definition: 'cat' },
      { term: 'perro', definition: 'dog' },
    ]);
  });

  it('returns nothing while a chosen custom separator is still blank', () => {
    const text = 'gato\tcat\nperro\tdog';

    expect(parseImportedCards(text, withSeparators({ term: 'custom' }))).toEqual([]);
    expect(parseImportedCards(text, withSeparators({ card: 'custom' }))).toEqual([]);
  });

  it('reads spreadsheet quoting in Comma and Tab mode', () => {
    /* As Excel saves a CSV: quotes around a cell that holds a comma, a quote
       (doubled) or a line break; plain cells left bare. */
    const csv = 'snow,"nieve, f."\n"say ""hi""","decir ""hola"""\nrain,lluvia\n"two\nlines",dos líneas';
    expect(parseImportedCards(csv, withSeparators({ term: 'comma' }))).toEqual([
      { term: 'snow', definition: 'nieve, f.' },
      { term: 'say "hi"', definition: 'decir "hola"' },
      { term: 'rain', definition: 'lluvia' },
      { term: 'two\nlines', definition: 'dos líneas' },
    ]);
    expect(parseImportedCards('gato\t"cat"\r\n"dog"\tperro', defaultSeparators())).toEqual([
      { term: 'gato', definition: 'cat' },
      { term: 'dog', definition: 'perro' },
    ]);
  });

  it('keeps a quote that is not around a whole cell, and custom separators literal', () => {
    expect(parseImportedCards('tv,5" screen', withSeparators({ term: 'comma' }))).toEqual([
      { term: 'tv', definition: '5" screen' },
    ]);
    const custom = withSeparators({ term: 'custom', termCustom: '=' });
    expect(parseImportedCards('gato="cat"', custom)).toEqual([{ term: 'gato', definition: '"cat"' }]);
  });

  it('returns nothing for empty input', () => {
    expect(parseImportedCards('', defaultSeparators())).toEqual([]);
    expect(parseImportedCards('   \n  ', defaultSeparators())).toEqual([]);
  });
});
