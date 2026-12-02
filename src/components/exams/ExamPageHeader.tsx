/* The top of an exam page and of its per-skill lists: back link, the exam's
   name and the General | Own switch. There is no variant picker on screen:
   the variant (IELTS Academic / General Training) comes from ?variant= and
   defaults to the exam's first one. */
import { useTranslation } from 'react-i18next';

import { BackLink } from '@/components/shell/BackLink';
import { PageHeader } from '@/components/shell/PageHeader';
import type { ExamView } from '@/lib/exams/overview';

import { SegmentedControl } from './SegmentedControl';

interface ExamPageHeaderProps {
  view: ExamView;
  title: string;
  subtitle: string;
  backLabel: string;
  onBack: () => void;
  onView: (view: ExamView) => void;
}

export const ExamPageHeader = ({
  view,
  title,
  subtitle,
  backLabel,
  onBack,
  onView,
}: ExamPageHeaderProps) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <BackLink label={backLabel} onClick={onBack} className="mb-4" />
        <PageHeader title={title} subtitle={subtitle} />
      </div>
      <SegmentedControl<ExamView>
        label={t('exams.page.view.label')}
        options={[
          { id: 'general', label: t('exams.page.view.general') },
          { id: 'own', label: t('exams.page.view.own') },
        ]}
        value={view}
        onChange={onView}
        className="mx-auto w-full max-w-[360px]"
      />
    </div>
  );
};
