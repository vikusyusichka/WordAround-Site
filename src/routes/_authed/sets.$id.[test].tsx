/* /sets/$id/test — a test made from one set's cards.

   The file is named sets.$id.[test].tsx, not sets.$id.test.tsx: the brackets
   keep "test" a plain path segment for the router while stopping the test
   runner from taking this page for a test file (*.test.tsx).

   ?class=…&assignment=… — started from homework: the test asks at least the
   questions the teacher set, and the result says whether it counted. */
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { SetTestScreen } from '@/components/setTest/SetTestScreen';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useClassAssignments } from '@/hooks/useAssignments';
import { useSetTest } from '@/hooks/useSetTest';
import { requiredQuestions, type Assignment, type HomeworkSearch } from '@/lib/assignments/model';
import { useStudySet } from '@/hooks/useStudySet';
import type { FlashcardSet } from '@/lib/models';
import { themeForHex } from '@/lib/setColors';

const text = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

export const Route = createFileRoute('/_authed/sets/$id/test')({
  validateSearch: (search: Record<string, unknown>): HomeworkSearch => ({
    class: text(search.class),
    assignment: text(search.assignment),
  }),
  component: SetTestPage,
});

function SetTestPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const classId = search.class ?? '';
  /* The homework, when the test was started from one: a class I can't read
     (or work since removed) just means a plain test. */
  const assignments = useClassAssignments(classId, !!search.assignment);
  const assignment = assignments.data?.find((a) => a.id === search.assignment && a.targetId === id);
  const waitingForHomework = !!classId && !!search.assignment && assignments.isLoading;
  /* My own set or someone else's shared one — a test works for both. */
  const { set, isLoading } = useStudySet(id);

  if (isLoading || waitingForHomework) {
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
      homework={
        assignment
          ? { assignment, onBack: () => void navigate({ to: '/classes/$id', params: { id: assignment.classId } }) }
          : undefined
      }
    />
  );
}

function SetTestSession({
  set,
  onExit,
  homework,
}: {
  set: FlashcardSet;
  onExit: () => void;
  homework?: { assignment: Assignment; onBack: () => void };
}) {
  const test = useSetTest(set, Date.now, homework ? requiredQuestions(homework.assignment, set.id) : null);
  return (
    <SetTestScreen set={set} theme={themeForHex(set.colorHex)} test={test} onExit={onExit} homework={homework} />
  );
}
