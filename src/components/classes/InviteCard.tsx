/* How students get into a class: its link, or its code typed on the Classes
   page. A new code replaces the old one, so a link that went too far (or a
   student who was removed) can be shut out. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowsClockwise, Copy, ShareNetwork } from '@phosphor-icons/react';

import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import { classJoinUrl } from '@/lib/classes/model';

interface InviteCardProps {
  classTitle: string;
  code: string;
  isReplacing: boolean;
  replaceFailed: boolean;
  onReplaceCode: () => void;
}

type CopyState = 'idle' | 'copied' | 'failed';

const smallButton =
  'flex h-11 items-center gap-2 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 text-[15px] font-semibold text-(--color-primary-blue) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none';

export const InviteCard = ({ classTitle, code, isReplacing, replaceFailed, onReplaceCode }: InviteCardProps) => {
  const { t } = useTranslation();
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [confirming, setConfirming] = useState(false);
  const url = classJoinUrl(code, window.location.origin);
  const canNativeShare = typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  return (
    <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
      <h2 className="mb-1 text-[18px] font-bold text-(--color-primary-blue-dark)">{t('classes.invite.title')}</h2>
      <p className="mb-4 text-[14px] font-medium text-(--color-text-secondary)">{t('classes.invite.body')}</p>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-(--color-text-secondary)">{t('classes.invite.code')}</span>
          <span
            aria-label={[...code].join(' ')}
            className="font-mono text-[30px] leading-none font-bold tracking-[0.22em] text-(--color-primary-blue-dark)"
          >
            {code}
          </span>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-(--color-text-secondary)">{t('classes.invite.link')}</span>
          <input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="h-12 w-full rounded-2xl border border-(--color-auth-field-border) bg-(--color-hover-wash) px-4 text-[14px] font-semibold text-(--color-primary-blue-dark) outline-none focus-visible:border-(--color-home-brand)"
          />
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void copy()}
            className="flex h-11 items-center gap-2 rounded-2xl bg-(--color-primary-blue-solid) px-4 text-[15px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <Copy size={18} weight="bold" aria-hidden />
            {copyState === 'copied' ? t('classes.invite.copied') : t('classes.invite.copy')}
          </button>
          {canNativeShare && (
            <button
              type="button"
              onClick={() => void navigator.share({ title: classTitle, url }).catch(() => {})}
              className={smallButton}
            >
              <ShareNetwork size={18} weight="bold" aria-hidden />
              {t('classes.invite.share')}
            </button>
          )}
          <button type="button" onClick={() => setConfirming(true)} disabled={isReplacing} className={smallButton}>
            <ArrowsClockwise size={18} weight="bold" aria-hidden />
            {t('classes.invite.newCode')}
          </button>
        </div>

        <p aria-live="polite" className="text-[14px] font-medium empty:hidden">
          {copyState === 'failed' && <span className="text-(--color-cs-red)">{t('classes.invite.copyFailed')}</span>}
          {replaceFailed && <span className="text-(--color-cs-red)">{t('classes.invite.newCodeError')}</span>}
        </p>
      </div>

      {confirming && (
        <ConfirmDialog
          title={t('classes.invite.newCodeTitle')}
          body={t('classes.invite.newCodeBody')}
          confirmLabel={t('classes.invite.newCodeConfirm')}
          isBusy={isReplacing}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            setCopyState('idle');
            onReplaceCode();
          }}
        />
      )}
    </SurfaceCard>
  );
};
