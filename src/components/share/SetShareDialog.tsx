/* The share dialog for one of my sets: reads how it is shared now and applies
   a new choice straight away. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ShareDialog } from '@/components/share/ShareDialog';
import { useMySharedSets, useSetVisibility, visibilityOf } from '@/hooks/useSharedSets';
import type { FlashcardSet } from '@/lib/models';
import { shareUrl, type ShareVisibility } from '@/lib/sharing';

interface SetShareDialogProps {
  set: FlashcardSet;
  onClose: () => void;
}

export const SetShareDialog = ({ set, onClose }: SetShareDialogProps) => {
  const { t } = useTranslation();
  const mine = useMySharedSets();
  const change = useSetVisibility();
  /* The choice shows at once and stays while the list of shared sets is read
     again behind it; a failure puts back what is really saved. */
  const [chosen, setChosen] = useState<ShareVisibility | null>(null);
  const visibility = chosen ?? visibilityOf(mine.data?.get(set.id));

  const choose = (next: ShareVisibility) => {
    setChosen(next);
    change.mutate({ set, visibility: next }, { onError: () => setChosen(null) });
  };

  return (
    <ShareDialog
      title={t('share.setTitle')}
      itemName={set.title}
      visibility={visibility}
      busyKey={change.isPending ? 'share.saving' : mine.isLoading ? 'share.loading' : null}
      errorKey={change.isError ? 'share.saveError' : mine.isError ? 'share.loadError' : null}
      url={shareUrl('s', set.id, window.location.origin)}
      onChangeVisibility={choose}
      onClose={onClose}
    />
  );
};
