/* /discover — what other people share publicly: sets, folders and own tests,
   found by the words of their titles. Open to visitors without an account.
   What is searched and which kind is shown live in the URL, so a search can
   be sent as a link and survives going back. */
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { GrammarSearchBar } from '@/components/grammar/GrammarSearchBar';
import { OptionPillGroup } from '@/components/practice/OptionPill';
import { SharedItemGrid } from '@/components/share/SharedItemGrid';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { PageHeader } from '@/components/shell/PageHeader';
import { useDiscover } from '@/hooks/useDiscover';
import { useUid } from '@/hooks/useUid';
import { DISCOVER_QUERY_MAX, type DiscoverKind } from '@/lib/discoverService';

/** How long typing has to pause before the search runs. */
const SEARCH_DELAY_MS = 350;

interface DiscoverPageProps {
  query: string;
  kind: DiscoverKind;
  onChange: (next: { query: string; kind: DiscoverKind }) => void;
}

export const DiscoverPage = ({ query, kind, onChange }: DiscoverPageProps) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(query);
  const results = useDiscover(kind, query);
  const uid = useUid();

  /* The URL follows the field after a pause, not on every key. */
  useEffect(() => {
    if (draft === query) return;
    const timer = setTimeout(() => onChange({ query: draft, kind }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, query, kind, onChange]);

  const items = results.data?.kind === kind ? results.data : undefined;

  return (
    <ContentContainer fluid>
      <PageHeader title={t('discover.title')} subtitle={t('discover.subtitle')} />

      {/* Stays in reach while scrolling the results, just under the top bar
          (QA: on a phone the field scrolled away after the first few cards).
          On a phone its background runs to the screen edges so cards slide
          under it cleanly. */}
      <div className="sticky top-[var(--app-bar-h,0px)] z-20 mb-6 flex flex-col gap-3 bg-(--color-app-bg)/95 py-3 backdrop-blur-md max-lg:shadow-[0_0_0_100vmax_color-mix(in_srgb,var(--color-app-bg)_95%,transparent)] max-lg:[clip-path:inset(0_-100vmax)]">
        <GrammarSearchBar
          value={draft}
          placeholder={t('discover.searchPlaceholder')}
          onChange={setDraft}
          maxLength={DISCOVER_QUERY_MAX}
        />
        <OptionPillGroup<DiscoverKind>
          options={[
            { id: 'sets', label: t('discover.tabs.sets') },
            { id: 'folders', label: t('discover.tabs.folders') },
            { id: 'tests', label: t('discover.tabs.tests') },
          ]}
          value={kind}
          onChange={(next) => onChange({ query: draft, kind: next })}
        />
      </div>

      {/* Discover only searches what people share; someone looking for
          their own set by name is in the wrong place, so say where to go. */}
      {uid && (
        <p className="-mt-3 mb-5 text-[14px] font-medium text-(--color-text-secondary)">
          {t('discover.ownHint')}{' '}
          <Link
            to="/sets"
            className="font-bold text-(--color-primary-blue) hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {t('discover.ownLink')}
          </Link>
        </p>
      )}

      <div aria-live="polite" aria-busy={results.isFetching}>
        {results.isError && !items ? (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
              {t('discover.loadError')}
            </p>
            <button
              type="button"
              onClick={() => void results.refetch()}
              className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
            >
              {t('sharedSet.retry')}
            </button>
          </div>
        ) : !items ? (
          <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
            {t('discover.loading')}
          </p>
        ) : items.items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-3xl border border-(--color-surface)/80 bg-(--color-surface)/70 px-6 py-14 text-center shadow-[0_6px_16px_rgba(0,0,0,0.04)]">
            <span className="text-[16px] font-medium text-(--color-text-secondary)">
              {query.trim() ? t('discover.noResults', { query: query.trim() }) : t('discover.empty')}
            </span>
          </div>
        ) : (
          <SharedItemGrid results={items} />
        )}
      </div>
    </ContentContainer>
  );
};
