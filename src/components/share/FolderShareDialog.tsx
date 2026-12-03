/* The share dialog for one of my folders. Sharing a folder also shares its
   private sets by link (the note says so), so the folder's link opens them. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ShareDialog } from '@/components/share/ShareDialog';
import { folderVisibilityOf, useFolderVisibility, useMySharedFolders } from '@/hooks/useSharedFolders';
import type { FlashcardSet, Folder } from '@/lib/models';
import { shareUrl, type ShareVisibility } from '@/lib/sharing';

interface FolderShareDialogProps {
  folder: Folder;
  sets: FlashcardSet[];
  onClose: () => void;
}

export const FolderShareDialog = ({ folder, sets, onClose }: FolderShareDialogProps) => {
  const { t } = useTranslation();
  const mine = useMySharedFolders();
  const change = useFolderVisibility();
  const [chosen, setChosen] = useState<ShareVisibility | null>(null);
  const visibility = chosen ?? folderVisibilityOf(mine.data?.get(folder.id));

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
      note={t('share.folderNote')}
      onChangeVisibility={choose}
      onClose={onClose}
    />
  );
};
