/* Parsing for the "import cards" screen: turns a pasted block of text into
   term/definition pairs. The user picks what separates a term from its
   definition, and what separates one card from the next — either a preset or
   their own string. Pure functions; the screen owns the UI state. */

export type TermSeparatorId = 'tab' | 'comma' | 'custom';
export type CardSeparatorId = 'newline' | 'semicolon' | 'custom';

export interface ImportSeparators {
  term: TermSeparatorId;
  /** Used only when `term` is 'custom'. */
  termCustom: string;
  card: CardSeparatorId;
  /** Used only when `card` is 'custom'. */
  cardCustom: string;
}

export interface ParsedCard {
  term: string;
  definition: string;
}

export const defaultSeparators = (): ImportSeparators => ({
  term: 'tab',
  termCustom: '',
  card: 'newline',
  cardCustom: '',
});

const TERM_LITERALS: Record<Exclude<TermSeparatorId, 'custom'>, string> = {
  tab: '\t',
  comma: ',',
};

const CARD_LITERALS: Record<Exclude<CardSeparatorId, 'custom'>, string> = {
  newline: '\n',
  semicolon: ';',
};

/** The actual string a separator choice stands for; '' when a custom one is blank. */
export const resolveTermSeparator = (separators: ImportSeparators): string =>
  separators.term === 'custom' ? separators.termCustom : TERM_LITERALS[separators.term];

export const resolveCardSeparator = (separators: ImportSeparators): string =>
  separators.card === 'custom' ? separators.cardCustom : CARD_LITERALS[separators.card];

/* A row with no term is not a card. A row with no definition still is — the
   editor can fill it in afterwards, which beats silently dropping the line. */
const toCard = (row: string, termSeparator: string): ParsedCard | null => {
  const at = row.indexOf(termSeparator);
  const term = (at === -1 ? row : row.slice(0, at)).trim();
  if (!term) return null;
  const definition = at === -1 ? '' : row.slice(at + termSeparator.length).trim();
  return { term, definition };
};

/* Spreadsheets (Excel, Google Sheets, Numbers) wrap a cell in double quotes
   when it holds the separator, a quote or a line break, and double any quote
   inside: "nieve, f." or "say ""hi""". Read that way, a quoted cell is one
   cell, with its quotes taken off — before, they stayed in the translation
   (QA). Fields come back untrimmed; the caller trims. */
const splitQuotedRows = (text: string, fieldSeparator: string, rowSeparator: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let i = 0;
  while (i < text.length) {
    /* A quote opens a quoted cell only at the start of one (spaces allowed). */
    if (text[i] === '"' && field.trim() === '') {
      field = '';
      i += 1;
      while (i < text.length) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        field += text[i];
        i += 1;
      }
      continue;
    }
    if (text.startsWith(fieldSeparator, i)) {
      row.push(field);
      field = '';
      i += fieldSeparator.length;
      continue;
    }
    if (text.startsWith(rowSeparator, i)) {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += rowSeparator.length;
      continue;
    }
    field += text[i];
    i += 1;
  }
  row.push(field);
  rows.push(row);
  return rows;
};

/** Parsed cards for the given text, or [] when either separator is unusable. */
export const parseImportedCards = (text: string, separators: ImportSeparators): ParsedCard[] => {
  const termSeparator = resolveTermSeparator(separators);
  const cardSeparator = resolveCardSeparator(separators);
  if (!termSeparator || !cardSeparator) return [];

  /* Pasted text from Windows apps carries CRLF; normalise so a newline
     separator matches and so no term ends up with a stray \r. */
  const normalized = text.replace(/\r\n/g, '\n');

  /* Comma and Tab are what spreadsheets export, so they follow the
     spreadsheet quoting rules. A separator of one's own is taken literally. */
  if (separators.term !== 'custom') {
    return splitQuotedRows(normalized, termSeparator, cardSeparator)
      .map(([first = '', ...rest]) => {
        const term = first.trim();
        /* Everything after the first cell is the definition, as before. */
        return term ? { term, definition: rest.join(termSeparator).trim() } : null;
      })
      .filter((card): card is ParsedCard => card !== null);
  }

  return normalized
    .split(cardSeparator)
    .map((row) => toCard(row, termSeparator))
    .filter((card): card is ParsedCard => card !== null);
};
