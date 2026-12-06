/* Sharing something of mine: who can see it, and its link.

   Choosing an option applies it straight away (there is no separate Save):
   the link is only worth copying once it works. The link and its buttons show
   only while the item is shared; for a private item the dialog says how to
   get one instead of offering a link that would open nothing.

   Used for sets now; folders and tests reuse it with their own wording. */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, ShareNetwork, X } from '@phosphor-icons/react';

import { VISIBILITY_OPTIONS } from '@/components/create/visibilityOptions';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { ShareVisibility } from '@/lib/sharing';

interface ShareDialogProps {
  /** Dialog heading, e.g. "Share set". */
  title: string;
  /** What is being shared, shown under the heading. */
  itemName: string;
  visibility: ShareVisibility;
  /** i18n key of what is under way (reading or saving who can see it), if
      anything; the choices wait until it is done. */
  busyKey: string | null;
  /** i18n key of the last failure, if any. */
  errorKey: string | null;
  url: string;
  /** A line under the choices about what sharing this item also shares. */
  note?: string;
  onChangeVisibility: (visibility: ShareVisibility) => void;
  onClose: () => void;
}

type CopyState = 'idle' | 'copied' | 'failed';

export const ShareDialog = ({
  title,
  itemName,
  visibility,
  busyKey,
  errorKey,
  url,
  note,
  onChangeVisibility,
  onClose,
}: ShareDialogProps) => {
  const { t } = useTranslation();
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const closeRef = useRef<HTMLButtonElement>(null);
  const isShared = visibility !== 'private';
  const isBusy = busyKey !== null;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true);
  useEscapeKey(true, onClose, 'document');

  /* A copied message about the old link would be misleading after a change. */
  useEffect(() => {
    setCopyState('idle');
  }, [visibility]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: itemName, url });
    } catch {
      /* Closing the share sheet rejects too; there is nothing to report. */
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(20, 24, 40, 0.28)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[480px] flex-col gap-5 overflow-y-auto rounded-[26px] bg-(--color-surface) p-6 shadow-[0_24px_60px_rgba(20,24,40,0.18)]"
      >
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2
              id="share-dialog-title"
              className="text-[19px] font-bold text-(--color-primary-blue-dark)"
            >
              {title}
            </h2>
            <p className="truncate text-[14px] font-medium text-(--color-text-secondary)">
              {itemName}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t('share.close')}
            className="grid size-10 shrink-0 place-items-center rounded-full text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <div role="radiogroup" aria-label={t('share.whoCanSee')} className="flex flex-col gap-2.5">
          {VISIBILITY_OPTIONS.map(({ key, labelKey, hintKey, Icon }) => {
            const selected = key === visibility;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isBusy}
                onClick={() => {
                  if (!selected) onChangeVisibility(key);
                }}
                className={[
                  'flex items-center gap-3.5 rounded-2xl border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none disabled:opacity-70',
                  selected
                    ? 'border-(--color-home-brand) bg-(--color-home-nav-sel-bg)'
                    : 'border-(--color-auth-field-border) hover:bg-(--color-hover-wash)',
                ].join(' ')}
              >
                <span
                  className={[
                    'grid size-10 shrink-0 place-items-center rounded-full',
                    selected
                      ? 'bg-(--color-home-brand) text-white'
                      : 'bg-(--color-hover-wash) text-(--color-text-secondary)',
                  ].join(' ')}
                >
                  <Icon size={18} weight={selected ? 'fill' : 'bold'} aria-hidden />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[15px] font-bold text-(--color-primary-blue-dark)">
                    {t(labelKey)}
                  </span>
                  <span className="text-[13px] leading-[1.4] font-medium text-(--color-text-secondary)">
                    {t(hintKey)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {note && (
          <p className="text-[13px] leading-[1.45] font-medium text-(--color-text-secondary)">{note}</p>
        )}

        {isShared ? (
          <div className="flex flex-col gap-2.5">
            <label className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-(--color-text-secondary)">
                {t('share.linkLabel')}
              </span>
              <input
                readOnly
                value={url}
                onFocus={(e) => e.currentTarget.select()}
                className="h-12 w-full rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 text-[14px] font-semibold text-(--color-primary-blue-dark) outline-none focus-visible:border-(--color-home-brand)"
              />
            </label>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => void copy()}
                disabled={isBusy}
                className="flex h-11 items-center gap-2 rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[15px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <Copy size={17} weight="bold" aria-hidden />
                {t('share.copy')}
              </button>
              {canNativeShare && (
                <button
                  type="button"
                  onClick={() => void nativeShare()}
                  disabled={isBusy}
                  className="flex h-11 items-center gap-2 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue-dark) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
                >
                  <ShareNetwork size={17} weight="bold" aria-hidden />
                  {t('share.send')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="rounded-2xl bg-(--color-hover-wash) px-4 py-3 text-[14px] font-medium text-(--color-text-secondary)">
            {t('share.privateNote')}
          </p>
        )}

        <div aria-live="polite" className="min-h-[20px] text-[14px] font-semibold">
          {busyKey ? (
            <span className="text-(--color-text-secondary)">{t(busyKey)}</span>
          ) : errorKey ? (
            <span role="alert" className="text-(--color-cs-red)">
              {t(errorKey)}
            </span>
          ) : copyState === 'copied' ? (
            <span className="text-(--color-cs-green)">{t('share.copied')}</span>
          ) : copyState === 'failed' ? (
            <span className="text-(--color-cs-red)">{t('share.copyFailed')}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
};
