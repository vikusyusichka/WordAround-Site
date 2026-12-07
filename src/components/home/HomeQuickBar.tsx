/* The top of Home: a search field for Discover, then My stats and Classes as
   plain icons. On a phone it stands in the top bar where the page title was;
   on a computer it sits to the right of the "Home" title.

   Typing here and pressing Enter (or the magnifier) opens Discover with the
   results for those words, so finding a set no longer starts with a trip to
   another page and a second field. With nothing typed it opens Discover as it
   is, to look around. */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { MagnifyingGlass } from '@phosphor-icons/react';

import { Icon } from '@/components/primitives/Icon';
import { DISCOVER_QUERY_MAX } from '@/lib/discoverService';
import { HOME_SHORTCUTS } from '@/lib/navigation';

/* Discover is the field; the other two stay links. */
const ICON_LINKS = HOME_SHORTCUTS.filter((s) => s.id !== 'discover');

interface HomeQuickBarProps {
  /** The phone's top bar: a short placeholder and smaller controls. */
  compact?: boolean;
}

export const HomeQuickBar = ({ compact = false }: HomeQuickBarProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    void navigate({ to: '/discover', search: { q: q || undefined } });
  };

  /* 44 px on a phone too: at 36 the icons were easy to miss with a thumb (QA). */
  const control = compact ? 'size-11 rounded-xl' : 'size-11 rounded-2xl';

  return (
    <div className={`flex min-w-0 flex-1 items-center ${compact ? 'gap-1.5' : 'gap-3'}`}>
      <form role="search" onSubmit={submit} className="relative flex min-w-0 flex-1 items-center">
        <button
          type="submit"
          aria-label={t('home.search.placeholder')}
          className="absolute left-0.5 grid size-10 place-items-center rounded-xl text-(--color-muted-text) transition-colors hover:bg-(--color-hover-wash) hover:text-(--color-home-brand) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          <MagnifyingGlass size={compact ? 16 : 18} weight="bold" />
        </button>
        <input
          type="search"
          enterKeyHint="search"
          value={query}
          maxLength={DISCOVER_QUERY_MAX}
          onChange={(e) => setQuery(e.target.value.slice(0, DISCOVER_QUERY_MAX))}
          placeholder={compact ? t('home.search.placeholder') : t('home.search.label')}
          aria-label={t('home.search.label')}
          className={`w-full min-w-0 border border-(--color-surface-border) bg-(--color-surface-card) pr-3 pl-10 font-medium text-(--color-primary-blue-dark) shadow-[0_2px_8px_rgba(0,0,0,0.04)] outline-none placeholder:text-(--color-muted-text) focus-visible:border-(--color-home-brand) [&::-webkit-search-cancel-button]:hidden ${
            compact ? 'h-11 rounded-xl text-[16px]' : 'h-11 rounded-2xl text-[15px]'
          }`}
        />
      </form>

      {ICON_LINKS.map((s) => (
        <Link
          key={s.id}
          to={s.to}
          aria-label={t(s.labelKey)}
          title={t(s.labelKey)}
          className={`grid shrink-0 place-items-center bg-(--color-home-nav-sel-bg) text-(--color-home-brand) transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none active:scale-[0.97] ${control}`}
        >
          <Icon name={s.icon} className={compact ? 'size-[18px]' : 'size-[22px]'} />
        </Link>
      ))}
    </div>
  );
};
