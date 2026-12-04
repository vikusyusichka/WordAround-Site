/* /stats — "My stats": what the learner practised on this website and how it
   went. The period lives in the URL (?range=today|month; the week needs none),
   so it survives a reload and going back. */
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Info } from '@phosphor-icons/react';

import { ActivityReport } from '@/components/activity/ActivityReport';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { PageHeader } from '@/components/shell/PageHeader';
import { useUid } from '@/hooks/useUid';
import { isActivityRange, type ActivityRange } from '@/lib/activity/summary';

interface StatsSearch {
  range?: ActivityRange;
}

export const Route = createFileRoute('/_authed/stats')({
  validateSearch: (search: Record<string, unknown>): StatsSearch => ({
    range: isActivityRange(search.range) && search.range !== 'week' ? search.range : undefined,
  }),
  component: StatsPage,
});

function StatsPage() {
  const { t } = useTranslation();
  const uid = useUid();
  const navigate = useNavigate();
  const { range } = Route.useSearch();

  return (
    <ContentContainer>
      <PageHeader title={t('stats.title')} subtitle={t('stats.subtitle')} />
      <p className="mb-6 flex items-start gap-2 rounded-2xl bg-(--color-home-nav-sel-bg) px-4 py-3 text-[14px] leading-snug font-medium text-(--color-primary-blue-dark)">
        <Info size={18} weight="bold" aria-hidden className="mt-0.5 shrink-0" />
        {t('stats.teacherNote')}
      </p>
      {uid && (
        <ActivityReport
          uid={uid}
          range={range ?? 'week'}
          linkSets
          onRangeChange={(next) =>
            void navigate({
              to: '/stats',
              search: { range: next === 'week' ? undefined : next },
              replace: true,
            })
          }
        />
      )}
    </ContentContainer>
  );
}
