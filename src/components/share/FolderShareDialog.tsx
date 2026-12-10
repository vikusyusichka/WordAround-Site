/* The share dialog for one of my folders. Sharing a folder also shares its
   private sets by link (the note says so), so the folder's link opens them. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ShareDialog } from '@/components/share/ShareDialog';
import { folderVisibilityOf, useFolderVisibility, useMySharedFolders } from '@/hooks/useSharedFolders';
import { useMySharedSets, visibilityOf } from '@/hooks/useSharedSets';
import type { FlashcardSet, Folder } from '@/lib/models';
import { shareUrl, type ShareVisibility } from '@/lib/sharing';

interface FolderShareDialogProps {
  folder: Folder;
  sets: FlashcardSet[];
  onClose: () => void;
}

export const FolderShareDialog = ({ folder, sets, onClose }: FolderShareDialogProps) => {
  const { t, i18n } = useTranslation();
  const mine = useMySharedFolders();
  const mySets = useMySharedSets();
  const change = useFolderVisibility();
  const [chosen, setChosen] = useState<ShareVisibility | null>(null);
  const visibility = chosen ?? folderVisibilityOf(mine.data?.get(folder.id));

  /* A private folder doesn't close its sets: each was shared by link and
     keeps its own link (a class's homework may use it). Say which, and how
     to close one — QA took the closed folder for closed sets. */
  const stillShared =
    visibility === 'private'
      ? sets.filter((s) => visibilityOf(mySets.data?.get(s.id)) !== 'private').map((s) => s.title)
      : [];
  const note =
    stillShared.length > 0
      ? t('share.folderSetsStillShared', {
          names: new Intl.ListFormat(i18n.resolvedLanguage, { type: 'conjunction' }).format(stillShared),
        })
      : t('share.folderNote');

  const choose = (next: ShareVisibility) => {
    setChosen(next);
    change.mutate({ folder, sets, visibility: next }, { onError: () => setChosen(null) });
  };

  return (
    <ShareDialog
      title={t('share.folderTitle')}
      itemName={folder.title}
      visibility={visibility}
      busyKey={change.isPending ? 'share.saving' : mine.isLoading ? 'share.loading' : null}
      errorKey={change.isError ? 'share.saveError' : mine.isError ? 'share.loadError' : null}
      url={shareUrl('f', folder.id, window.location.origin)}
      note={note}
      onChangeVisibility={choose}
      onClose={onClose}
    />
  );
};
