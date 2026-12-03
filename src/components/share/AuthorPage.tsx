/* /u/<uid> — everything one person shares publicly: sets, folders and own
   tests. Their name comes from what they share (there is no public profile),
   so someone who shares nothing publicly has an empty page and no name. */
import { useTranslation } from 'react-i18next';

import { SharedItemGrid } from '@/components/share/SharedItemGrid';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { PageHeader } from '@/components/shell/PageHeader';
import { useDiscover, type DiscoverResults } from '@/hooks/useDiscover';
import { useSessionStore } from '@/stores/sessionStore';

const authorNameIn = (lists: (DiscoverResults | undefined)[]): string => {
  for (const list of lists) {
    const named = list?.items.find((item) => item.ownerName);
    if (named) return named.ownerName;
  }
  return '';
};

export const AuthorPage = ({ uid }: { uid: string }) => {
  const { t } = useTranslation();
  const sets = useDiscover('sets', '', uid);
  const folders = useDiscover('folders', '', uid);
  const tests = useDiscover('tests', '', uid);
  const isMe = useSessionStore(
    (s) => s.state.kind === 'authenticated' && s.state.user.uid === uid,
  );

  const lists = [sets, folders, tests];
  const isLoading = lists.some((q) => q.isLoading);
  const failed = lists.find((q) => q.isError);
  const name = authorNameIn(lists.map((q) => q.data));
  const isEmpty = !isLoading && lists.every((q) => (q.data?.items.length ?? 0) === 0);

  const sections: { key: string; title: string; data: DiscoverResults | undefined }[] = [
    { key: 'sets', title: t('discover.tabs.sets'), data: sets.data },
    { key: 'folders', title: t('discover.tabs.folders'), data: folders.data },
    { key: 'tests', title: t('discover.tabs.tests'), data: tests.data },
  ];

  return (
    <ContentContainer fluid>
      <PageHeader
        title={name || t('author.title')}
        subtitle={isMe ? t('author.mine') : t('author.subtitle')}
      />

      {isLoading ? (
        <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
          {t('discover.loading')}
        </p>
      ) : failed && isEmpty ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
            {t('discover.loadError')}
          </p>
          <button
            type="button"
            onClick={() => lists.forEach((q) => void q.refetch())}
            className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {t('sharedSet.retry')}
          </button>
        </div>
      ) : isEmpty ? (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-(--color-surface)/80 bg-(--color-surface)/70 px-6 py-14 text-center shadow-[0_6px_16px_rgba(0,0,0,0.04)]">
          <span className="text-[16px] font-medium text-(--color-text-secondary)">
            {t('author.empty')}
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {sections.map(
            ({ key, title, data }) =>
              data &&
              data.items.length > 0 && (
                <section key={key} className="flex flex-col gap-3">
                  <h2 className="text-[19px] font-bold text-(--color-primary-blue-dark)">{title}</h2>
                  <SharedItemGrid results={data} hideAuthor />
                </section>
              ),
          )}
        </div>
      )}
    </ContentContainer>
  );
};
