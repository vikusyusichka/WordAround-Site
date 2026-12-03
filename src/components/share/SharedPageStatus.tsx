/* The states a page opened from a share link can be in before it has
   something to show: still loading, couldn't load (with a retry), or nothing
   there — a mistyped link, or the author stopped sharing. */
import { useTranslation } from 'react-i18next';

import { ContentContainer } from '@/components/shell/ContentContainer';

type SharedPageStatusProps =
  | { kind: 'loading'; loadingText: string }
  | { kind: 'error'; onRetry: () => void }
  | { kind: 'notFound'; title: string };

export const SharedPageStatus = (props: SharedPageStatusProps) => {
  const { t } = useTranslation();

  if (props.kind === 'loading') {
    return (
      <ContentContainer>
        <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
          {props.loadingText}
        </p>
      </ContentContainer>
    );
  }

  const isError = props.kind === 'error';
  return (
    <ContentContainer>
      <div className="mx-auto flex max-w-[560px] flex-col items-center gap-3 py-16 text-center">
        <h1 className="text-[26px] font-bold text-(--color-primary-blue-dark)">
          {isError ? t('sharedSet.loadError') : props.title}
        </h1>
        <p className="text-[15px] font-medium text-(--color-text-secondary)">
          {isError ? t('sharedSet.loadErrorBody') : t('sharedSet.notFoundBody')}
        </p>
        {isError && (
          <button
            type="button"
            onClick={props.onRetry}
            className="mt-2 h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {t('sharedSet.retry')}
          </button>
        )}
      </div>
    </ContentContainer>
  );
};
