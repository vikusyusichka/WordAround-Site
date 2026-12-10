/* /exams/custom/new — the constructor, starting from an empty test.
   ?exam=ielts&skill=reading (from an exam page's "Create a test") starts it
   already tied to that exam and skill, in the exam's language, with a first
   section of the matching kind where the constructor has one. */
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { TestEditor } from '@/components/customTests/TestEditor';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { LeaveGuardDialog } from '@/components/shell/LeaveGuardDialog';
import { PageHeader } from '@/components/shell/PageHeader';
import { useSaveTest } from '@/hooks/useCustomTests';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useUid } from '@/hooks/useUid';
import { newSection, SECTION_KINDS, type CustomSectionKind, type CustomTest } from '@/lib/customTests/model';
import { findExam } from '@/lib/exams/registry';
import { isExamSkill } from '@/lib/exams/skills';
import type { ExamSkill } from '@/lib/exams/types';
import { useSessionStore } from '@/stores/sessionStore';

interface NewTestSearch {
  exam?: string;
  skill?: ExamSkill;
}

export const Route = createFileRoute('/_authed/exams/custom/new')({
  validateSearch: (search: Record<string, unknown>): NewTestSearch => ({
    exam: typeof search.exam === 'string' && findExam(search.exam) ? search.exam : undefined,
    skill: isExamSkill(search.skill) ? search.skill : undefined,
  }),
  component: NewTestPage,
});

const isSectionKind = (skill: ExamSkill | undefined): skill is CustomSectionKind =>
  (SECTION_KINDS as string[]).includes(skill ?? '');

function NewTestPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const uid = useUid();
  const name = useSessionStore((s) => s.currentName);
  const saveTest = useSaveTest();
  const search = Route.useSearch();
  const exam = search.exam ? findExam(search.exam) : undefined;
  const skill = exam ? search.skill : undefined;
  const [initial] = useState<CustomTest>(() => {
    const now = Date.now();
    return {
      id: crypto.randomUUID(),
      ownerId: uid ?? '',
      ownerName: name ?? '',
      title: '',
      description: '',
      languageId: exam?.languageId ?? 'english',
      timeLimitMinutes: null,
      sections: isSectionKind(skill) ? [newSection(skill)] : [],
      ...(exam ? { exam: exam.id, skill: skill ?? null } : {}),
      createdAt: now,
      updatedAt: now,
    };
  });

  const [isDirty, setIsDirty] = useState(false);
  const guard = useLeaveGuard(isDirty);

  /* Back to where "Create a test" was pressed. Back and Cancel ask first
     when something was entered (QA: they went straight out and the draft was
     gone); only a finished save leaves without asking. */
  const back = () =>
    void (exam
      ? skill
        ? navigate({ to: '/exams/$examId/$skill', params: { examId: exam.id, skill }, search: { view: 'own' } })
        : navigate({ to: '/exams/$examId', params: { examId: exam.id }, search: { view: 'own' } })
      : navigate({ to: '/exams', search: { tab: 'custom' } }));

  return (
    <ContentContainer>
      <PageHeader back={{ label: exam ? exam.name : t('exams.tabs.custom'), onClick: back }} title={t('exams.custom.newTitle')} subtitle={t('exams.custom.newSubtitle')} />
      <TestEditor
        initial={initial}
        isSaving={saveTest.isPending}
        saveFailed={saveTest.isError}
        onCancel={back}
        onDirtyChange={setIsDirty}
        onSave={(test) =>
          saveTest.mutate(
            { ...test, ownerId: uid ?? test.ownerId, ownerName: name ?? '', updatedAt: Date.now() },
            {
              onSuccess: () =>
                void guard.leave(() =>
                  navigate({ to: '/exams/custom/$testId', params: { testId: test.id } }),
                ),
            },
          )
        }
      />
      <LeaveGuardDialog blocker={guard.blocker} />
    </ContentContainer>
  );
}
