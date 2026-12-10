/* /exams/custom/$testId/edit — the constructor on an existing test. Only its
   author gets the editor; anyone else is sent to the test page. */
import { useState } from 'react';
import { createFileRoute, Navigate, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { TestEditor } from '@/components/customTests/TestEditor';
import { TestStatus } from '@/components/customTests/TestStatus';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { LeaveGuardDialog } from '@/components/shell/LeaveGuardDialog';
import { PageHeader } from '@/components/shell/PageHeader';
import { useCustomTest, useSaveTest } from '@/hooks/useCustomTests';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useUid } from '@/hooks/useUid';

export const Route = createFileRoute('/_authed/exams/custom/$testId/edit')({
  component: EditTestPage,
});

function EditTestPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { testId } = Route.useParams();
  const uid = useUid();
  const test = useCustomTest(testId);
  const saveTest = useSaveTest();
  /* Back and Cancel ask before dropping changes; a finished save doesn't. */
  const [isDirty, setIsDirty] = useState(false);
  const guard = useLeaveGuard(isDirty);
  const back = () => void navigate({ to: '/exams/custom/$testId', params: { testId } });
  const leaveSaved = () => void guard.leave(() => navigate({ to: '/exams/custom/$testId', params: { testId } }));

  if (!test.data) return <TestStatus query={test} />;
  if (test.data.ownerId !== uid) return <Navigate to="/exams/custom/$testId" params={{ testId }} />;

  return (
    <ContentContainer>
      <PageHeader back={{ label: test.data.title, onClick: back }} title={t('exams.custom.editTitle')} />
      <TestEditor
        initial={test.data}
        isSaving={saveTest.isPending}
        saveFailed={saveTest.isError}
        onCancel={back}
        onDirtyChange={setIsDirty}
        onSave={(updated) => saveTest.mutate({ ...updated, updatedAt: Date.now() }, { onSuccess: leaveSaved })}
      />
      <LeaveGuardDialog blocker={guard.blocker} />
    </ContentContainer>
  );
}
