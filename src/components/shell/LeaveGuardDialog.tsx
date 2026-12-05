/* "Leave without saving?" — shown while useLeaveGuard holds a navigation. */
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import type { LeaveGuardBlocker } from '@/hooks/useLeaveGuard';

export const LeaveGuardDialog = ({ blocker }: { blocker: LeaveGuardBlocker }) => {
  const { t } = useTranslation();
  if (blocker.status !== 'blocked') return null;

  return (
    <ConfirmDialog
      title={t('common.unsaved.title')}
      body={t('common.unsaved.body')}
      confirmLabel={t('common.unsaved.leave')}
      layerClassName="z-[80]"
      onConfirm={() => blocker.proceed()}
      onCancel={() => blocker.reset()}
    />
  );
};
