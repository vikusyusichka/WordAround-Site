/* /sets/$id/memorize — the guided Memorize session for one set. */
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { MemorizeScreen } from '@/components/memorize/MemorizeScreen';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useMemorize } from '@/hooks/useMemorize';
import { useStudySet } from '@/hooks/useStudySet';
import type { FlashcardSet } from '@/lib/models';
import { themeForHex } from '@/lib/setColors';

export const Route = createFileRoute('/_authed/sets/$id/memorize')({
  component: MemorizePage,
});

function MemorizePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = Route.useParams();
  /* My own set or someone else's shared one — Memorize works for both. */
  const { set, isLoading } = useStudySet(id);

  if (isLoading) {
    return (
      <ContentContainer>
        <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('sets.loading')}</p>
      </ContentContainer>
    );
  }

  if (!set) {
    return (
      <ContentContainer>
        <h1 className="mb-2 text-[26px] font-bold text-(--color-primary-blue-dark)">
          {t('sets.notFoundTitle')}
        </h1>
        <button
          type="button"
          onClick={() => void navigate({ to: '/sets' })}
          className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:outline-none"
        >
          {t('sets.backToSets')}
        </button>
      </ContentContainer>
    );
  }

  /* Keyed by the set so moving to another set's Memorize starts fresh. */
  return (
    <MemorizeSession
      key={set.id}
      set={set}
      onExit={() => void navigate({ to: '/sets/$id', params: { id: set.id } })}
    />
  );
}

function MemorizeSession({ set, onExit }: { set: FlashcardSet; onExit: () => void }) {
  const memorize = useMemorize(set);
  return (
    <MemorizeScreen set={set} theme={themeForHex(set.colorHex)} memorize={memorize} onExit={onExit} />
  );
}
