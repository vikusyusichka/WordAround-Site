/* The share dialog for one of my own tests. The link is /t/<id>, which opens
   signed out too; taking the test still needs an account, because the author
   sees each taker's name and result. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ShareDialog } from '@/components/share/ShareDialog';
import { useTestVisibility } from '@/hooks/useCustomTests';
import { testVisibility, type CustomTest } from '@/lib/customTests/model';
import { shareUrl, type ShareVisibility } from '@/lib/sharing';

interface TestShareDialogProps {
  test: CustomTest;
  onClose: () => void;
}

export const TestShareDialog = ({ test, onClose }: TestShareDialogProps) => {
  const { t } = useTranslation();
  const change = useTestVisibility();
  const [chosen, setChosen] = useState<ShareVisibility | null>(null);
  const visibility = chosen ?? testVisibility(test);

  const choose = (next: ShareVisibility) => {
    setChosen(next);
    change.mutate({ test, visibility: next }, { onError: () => setChosen(null) });
  };

  return (
    <ShareDialog
      title={t('share.testTitle')}
      itemName={test.title}
      visibility={visibility}
      busyKey={change.isPending ? 'share.saving' : null}
      errorKey={change.isError ? 'share.saveError' : null}
      url={shareUrl('t', test.id, window.location.origin)}
      note={t('share.testNote')}
      onChangeVisibility={choose}
      onClose={onClose}
    />
  );
};
