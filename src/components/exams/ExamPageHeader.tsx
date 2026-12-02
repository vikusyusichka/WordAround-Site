/* The top of an exam page and of its per-skill lists: back link, the exam's
   name, the variant pills (IELTS Academic / General Training — they filter
   every official item below) and the General | Own switch. */
import { useTranslation } from 'react-i18next';

import { OptionPillGroup } from '@/components/practice/OptionPill';
import { BackLink } from '@/components/shell/BackLink';
import { PageHeader } from '@/components/shell/PageHeader';
import { examAccent } from '@/lib/exams/display';
import type { ExamView } from '@/lib/exams/overview';
import type { ExamSpec, ExamVariant } from '@/lib/exams/types';

import { SegmentedControl } from './SegmentedControl';

interface ExamPageHeaderProps {
  exam: ExamSpec;
  variant: ExamVariant;
  view: ExamView;
  title: string;
  subtitle: string;
  backLabel: string;
  onBack: () => void;
  onVariant: (variantId: string) => void;
  onView: (view: ExamView) => void;
}

export const ExamPageHeader = ({
  exam,
  variant,
  view,
  title,
  subtitle,
  backLabel,
  onBack,
  onVariant,
  onView,
}: ExamPageHeaderProps) => {
  const { t } = useTranslation();
  const { accent } = examAccent(exam.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <BackLink label={backLabel} onClick={onBack} className="mb-4" />
        <PageHeader title={title} subtitle={subtitle} />
        {exam.variants.length > 1 && (
          <OptionPillGroup
            options={exam.variants.map((v) => ({ id: v.id, label: v.title }))}
            value={variant.id}
            accent={accent}
            onChange={onVariant}
          />
        )}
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
