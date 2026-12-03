/* /sets/$id/test — a test made from one set's cards.

   The file is named sets.$id.[test].tsx, not sets.$id.test.tsx: the brackets
   keep "test" a plain path segment for the router while stopping the test
   runner from taking this page for a test file (*.test.tsx). */
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { SetTestScreen } from '@/components/setTest/SetTestScreen';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useSetTest } from '@/hooks/useSetTest';
import { useStudySet } from '@/hooks/useStudySet';
import type { FlashcardSet } from '@/lib/models';
import { themeForHex } from '@/lib/setColors';

export const Route = createFileRoute('/_authed/sets/$id/test')({
  component: SetTestPage,
});

function SetTestPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = Route.useParams();
  /* My own set or someone else's shared one — a test works for both. */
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

  /* Keyed by the set so moving to another set's test starts fresh. */
  return (
    <SetTestSession
      key={set.id}
      set={set}
      onExit={() => void navigate({ to: '/sets/$id', params: { id: set.id } })}
    />
  );
}

function SetTestSession({ set, onExit }: { set: FlashcardSet; onExit: () => void }) {
  const test = useSetTest(set);
  return <SetTestScreen set={set} theme={themeForHex(set.colorHex)} test={test} onExit={onExit} />;
}
