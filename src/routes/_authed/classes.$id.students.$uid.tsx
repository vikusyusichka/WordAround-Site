/* /classes/<id>/students/<uid> — one student's work and practice, for the
   class's teacher only. The period lives in the URL, as on My stats
   (?range=today|month; the week needs none). */
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { UnavailableClassView } from '@/components/classes/StudentClassView';
import { TeacherStudentView } from '@/components/classes/TeacherStudentView';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useClassDetail } from '@/hooks/useClasses';
import { useUid } from '@/hooks/useUid';
import { isActivityRange, type ActivityRange } from '@/lib/activity/summary';

interface StudentSearch {
  range?: ActivityRange;
}

export const Route = createFileRoute('/_authed/classes/$id/students/$uid')({
  validateSearch: (search: Record<string, unknown>): StudentSearch => ({
    range: isActivityRange(search.range) && search.range !== 'week' ? search.range : undefined,
  }),
  component: StudentPage,
});

function StudentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id, uid: studentUid } = Route.useParams();
  const { range } = Route.useSearch();
  const uid = useUid();
  const detail = useClassDetail(id);
  const cls = detail.data;

  let content;
  if (detail.isLoading) {
    content = (
      <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
        {t('classes.loading')}
      </p>
    );
  } else if (detail.isError) {
    content = (
      <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
        {t('classes.loadError')}
      </p>
    );
  } else if (!cls || cls.ownerId !== uid) {
    content = <UnavailableClassView membership={undefined} memberships={[]} />;
  } else {
    content = (
      <TeacherStudentView
        cls={cls}
        studentUid={studentUid}
        range={range ?? 'week'}
        onRangeChange={(next) =>
          void navigate({
            to: '/classes/$id/students/$uid',
            params: { id, uid: studentUid },
            search: { range: next === 'week' ? undefined : next },
            replace: true,
          })
        }
      />
    );
  }

  return <ContentContainer>{content}</ContentContainer>;
}
