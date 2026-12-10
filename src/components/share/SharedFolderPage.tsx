/* /f/<folderId> — a folder someone shared: its name and the shared sets in
   it, each opening its own /s/ page. Open to visitors without an account. */
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { ThemedScreen } from '@/components/create/ThemedScreen';
import { SetItem } from '@/components/home/SetItem';
import { Icon } from '@/components/primitives/Icon';
import { AuthorLink } from '@/components/share/AuthorLink';
import { SharedPageStatus } from '@/components/share/SharedPageStatus';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useSharedFolder, useSharedFolderSets } from '@/hooks/useSharedFolders';
import { passHomework, type HomeworkSearch } from '@/lib/assignments/model';
import { previewOfShared } from '@/lib/sharedPreview';
import { themeForHex } from '@/lib/setColors';
import { useSessionStore } from '@/stores/sessionStore';

const EMPTY: string[] = [];

/** `homework`: opened from a folder set-test assignment — handed on to each
    set, so its Test knows which homework it is for. */
export const SharedFolderPage = ({ folderId, homework }: { folderId: string; homework?: HomeworkSearch }) => {
  const { t } = useTranslation();
  const folder = useSharedFolder(folderId);
  const sets = useSharedFolderSets(folder.data?.setIds ?? EMPTY);
  const uid = useSessionStore((s) => (s.state.kind === 'authenticated' ? s.state.user.uid : null));

  if (folder.isLoading) {
    return <SharedPageStatus kind="loading" loadingText={t('sharedFolder.loading')} />;
  }
  if (folder.isError) {
    return <SharedPageStatus kind="error" onRetry={() => void folder.refetch()} />;
  }
  if (!folder.data) {
    return <SharedPageStatus kind="notFound" title={t('sharedFolder.notFoundTitle')} />;
  }

  const data = folder.data;
  const theme = themeForHex(data.colorHex);
  const isMine = uid !== null && uid === data.ownerId;

  return (
    <ContentContainer fluid>
      <ThemedScreen background={theme.screenBackground} />

      <div
        className="mb-6 flex items-center gap-5 rounded-3xl border p-6 shadow-[0_6px_16px_rgba(0,0,0,0.04)]"
        style={{ background: theme.previewBackground, borderColor: theme.softBorderColor }}
      >
        <span
          className="grid size-16 shrink-0 place-items-center rounded-2xl"
          style={{ background: theme.accent }}
        >
          <Icon name="folder.fill" className="size-8 text-white" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-[26px] leading-tight font-bold break-words" style={{ color: theme.titleColor }}>
            {data.title}
          </h1>
          <p className="text-[14px] font-semibold" style={{ color: theme.mutedTextColor }}>
            <AuthorLink ownerId={data.ownerId} ownerName={data.ownerName} /> ·{' '}
            {t('sharedFolder.setCount', { count: sets.sets.length })}
          </p>
          {data.description && (
            <p className="text-[15px] font-medium text-(--color-cs-text-muted)">{data.description}</p>
          )}
        </div>
      </div>

      {isMine && (
        <div
          className="mb-6 flex flex-wrap items-center gap-3 rounded-[18px] px-4 py-3"
          style={{ background: theme.sectionBackground }}
        >
          <span className="flex-1 text-[14px] font-semibold" style={{ color: theme.titleColor }}>
            {t('sharedFolder.yours')}
          </span>
          <Link
            to="/folders/$id"
            params={{ id: data.id }}
            className="rounded-xl px-3 py-2 text-[14px] font-bold focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
            style={{ color: theme.accent }}
          >
            {t('sharedFolder.openYours')}
          </Link>
        </div>
      )}

      {sets.isLoading ? (
        <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
          {t('sharedSet.loading')}
        </p>
      ) : sets.isError ? (
        <SharedPageStatus kind="error" onRetry={() => void folder.refetch()} />
      ) : sets.sets.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-(--color-surface)/80 bg-(--color-surface)/70 px-6 py-14 text-center shadow-[0_6px_16px_rgba(0,0,0,0.04)]">
          <span className="text-[16px] font-medium text-(--color-text-secondary)">
            {t('sharedFolder.noSets')}
          </span>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {sets.sets.map((set) => (
            <Link
              key={set.id}
              to="/s/$setId"
              params={{ setId: set.id }}
              search={passHomework(homework) ?? {}}
              className="rounded-[22px] text-left transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none md:rounded-[26px]"
            >
              <SetItem
                item={previewOfShared(set, t('sets.cardCount', { count: set.cardCount }))}
                showsArrow={false}
                variant="tile"
              />
            </Link>
          ))}
        </div>
      )}
    </ContentContainer>
  );
};
