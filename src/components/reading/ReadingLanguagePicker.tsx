/* Text-language chips for the Reading setup screens. Eight popular languages
   (plus the selected one, if it is not among them) and a "More" button that
   opens the full list with a search field. Colours come from the Reading mode
   variables, so the selected chip is teal in My Texts, amber in From Sets,
   pink in Story and coral in Speed. */
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CaretDown, MagnifyingGlass } from '@phosphor-icons/react';

import { OptionPill } from '@/components/practice/OptionPill';
import { READING_ACCENT, READING_ACCENT_TEXT } from '@/lib/readingTheme';
import {
  filterTextLanguages,
  POPULAR_TEXT_LANGUAGE_IDS,
  TEXT_LANGUAGES,
  textLanguageById,
} from '@/lib/textLanguages';

interface ReadingLanguagePickerProps {
  value: string;
  onChange: (id: string) => void;
  /** Overrides the mode accent (defaults to var(--reading-accent)). */
  accent?: string;
  accentText?: string;
  /** Small line under the chips, e.g. "Detected from your text". */
  note?: string;
}

export const ReadingLanguagePicker = ({
  value,
  onChange,
  accent = READING_ACCENT,
  accentText = READING_ACCENT_TEXT,
  note,
}: ReadingLanguagePickerProps) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const listId = useId();

  const popular = TEXT_LANGUAGES.filter((l) => POPULAR_TEXT_LANGUAGE_IDS.includes(l.id));
  const compact = popular.some((l) => l.id === value)
    ? popular
    : [...popular, textLanguageById(value)];
  const matches = filterTextLanguages(query);

  const chip = (id: string, label: string, title: string) => (
    <span key={id} title={title}>
      <OptionPill
        label={label}
        selected={id === value}
        accent={accent}
        accentDark={accentText}
        onClick={() => onChange(id)}
      />
    </span>
  );

  return (
    <div className="flex flex-col gap-2.5">
      {!expanded && (
        <div className="flex flex-wrap gap-2">
          {compact.map((l) => chip(l.id, l.englishName, l.nativeName))}
        </div>
      )}

      {expanded && (
        <div
          className="flex flex-col gap-2 rounded-2xl border bg-(--color-surface) p-3"
          style={{ borderColor: `color-mix(in srgb, ${accent} 22%, transparent)` }}
        >
          <label className="flex items-center gap-2 rounded-full border border-(--color-auth-field-border) px-3.5 py-2">
            <MagnifyingGlass size={14} weight="bold" style={{ color: accent }} aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('practice.language.search')}
              aria-label={t('practice.language.search')}
              aria-controls={listId}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="w-full min-w-0 bg-transparent text-[14px] font-medium text-(--color-primary-blue-dark) outline-none"
            />
          </label>
          <div id={listId} className="flex max-h-[240px] flex-wrap gap-2 overflow-y-auto p-0.5">
            {matches.length === 0 ? (
              <p className="px-1 py-2 text-[14px] font-medium text-(--color-text-secondary)">
                {t('practice.language.noMatch')}
              </p>
            ) : (
              matches.map((l) => chip(l.id, l.englishName, l.nativeName))
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded((v) => !v);
            setQuery('');
          }}
          className="flex items-center gap-1 text-[13px] font-bold hover:underline focus-visible:outline-none"
          style={{ color: accentText }}
        >
          {expanded ? t('reading.language.less') : t('reading.language.more', { count: TEXT_LANGUAGES.length })}
          <CaretDown size={12} weight="bold" className={expanded ? 'rotate-180' : ''} />
        </button>
        {note && (
          <span className="text-[12px] font-medium text-(--color-text-secondary)">{note}</span>
        )}
      </div>
    </div>
  );
};
