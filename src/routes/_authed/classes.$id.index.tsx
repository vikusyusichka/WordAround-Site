/* /classes/<id> — one class: the teacher's view of it, or a student's. The
   period the teacher's student table covers lives in the URL, as on My stats
   (?range=today|month; the week needs none). */
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { StudentClassView, UnavailableClassView } from '@/components/classes/StudentClassView';
import { TeacherClassView } from '@/components/classes/TeacherClassView';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useClassDetail, useMyMemberships } from '@/hooks/useClasses';
import { useUid } from '@/hooks/useUid';
import { isActivityRange, type ActivityRange } from '@/lib/activity/summary';

interface ClassSearch {
  range?: ActivityRange;
}

export const Route = createFileRoute('/_authed/classes/$id/')({
  validateSearch: (search: Record<string, unknown>): ClassSearch => ({
    range: isActivityRange(search.range) && search.range !== 'week' ? search.range : undefined,
  }),
  component: ClassPage,
});

function ClassPage() {
  const { t } = useTranslation();
  const { id } = Route.useParams();
  const { range } = Route.useSearch();
  const navigate = useNavigate();
  const uid = useUid();
  const detail = useClassDetail(id);
  const memberships = useMyMemberships();

  const all = memberships.data ?? [];
  const membership = all.find((m) => m.classId === id);
  const cls = detail.data;

  let content;
  if (detail.isLoading || (cls && cls.ownerId !== uid && memberships.isLoading)) {
    content = (
      <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
        {t('classes.loading')}
      </p>
    );
  } else if (detail.isError || (cls && cls.ownerId !== uid && memberships.isError)) {
    content = (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
          {t('classes.loadError')}
        </p>
        <button
          type="button"
          onClick={() => {
            void detail.refetch();
            void memberships.refetch();
          }}
          className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          {t('stats.retry')}
        </button>
      </div>
    );
  } else if (cls && cls.ownerId === uid) {
    content = (
      <TeacherClassView
        cls={cls}
        range={range ?? 'week'}
        onRangeChange={(next) =>
          void navigate({
            to: '/classes/$id',
            params: { id },
            search: { range: next === 'week' ? undefined : next },
            replace: true,
          })
        }
      />
    );
  } else if (cls) {
    /* Readable means the student is on the roster; their own record of it is
       normally there too, and stands in from the class if it isn't. */
    content = (
      <StudentClassView
        cls={cls}
        memberships={all}
        membership={
          membership ?? {
            classId: cls.id,
            className: cls.name,
            teacherId: cls.ownerId,
            teacherName: cls.teacherName,
            joinedAt: cls.createdAt,
          }
        }
      />
    );
  } else {
    content = <UnavailableClassView membership={membership} memberships={all} />;
  }

  return <ContentContainer>{content}</ContentContainer>;
}
