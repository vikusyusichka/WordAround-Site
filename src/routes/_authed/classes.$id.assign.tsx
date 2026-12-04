/* /classes/<id>/assign — giving the class some work. Its teacher only. */
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { AssignmentForm } from '@/components/assignments/AssignmentForm';
import { UnavailableClassView } from '@/components/classes/StudentClassView';
import { BackLink } from '@/components/shell/BackLink';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { PageHeader } from '@/components/shell/PageHeader';
import { useClassDetail } from '@/hooks/useClasses';
import { useUid } from '@/hooks/useUid';

export const Route = createFileRoute('/_authed/classes/$id/assign')({
  component: AssignPage,
});

function AssignPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = Route.useParams();
  const uid = useUid();
  const detail = useClassDetail(id);
  const cls = detail.data;
  const backToClass = () => void navigate({ to: '/classes/$id', params: { id } });

  if (detail.isLoading) {
    return (
      <ContentContainer>
        <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
          {t('classes.loading')}
        </p>
      </ContentContainer>
    );
  }
  if (detail.isError) {
    return (
      <ContentContainer>
        <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
          {t('classes.loadError')}
        </p>
      </ContentContainer>
    );
  }
  if (!cls || cls.ownerId !== uid) {
    return (
      <ContentContainer>
        <UnavailableClassView membership={undefined} memberships={[]} />
      </ContentContainer>
    );
  }

  return (
    <ContentContainer>
      <BackLink label={cls.name} onClick={backToClass} className="mb-4" />
      <PageHeader title={t('assignments.form.title')} subtitle={t('assignments.form.subtitle', { name: cls.name })} />
      <AssignmentForm classId={cls.id} onDone={backToClass} onCancel={backToClass} />
    </ContentContainer>
  );
}
