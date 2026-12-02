/* One skill of an exam — /exams/$examId/$skill?variant=…&view=general|own.

   General: every official practice item for the skill in the variant, as a
   numbered list (full tests, then sample tasks by question type).
   Own: the learner's own tests for this exam and skill, plus Create a test.

   Same header as the exam page, so the variant pills and the General | Own
   switch stay in reach. */
import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { ExamPageHeader } from '@/components/exams/ExamPageHeader';
import { OfficialItemList } from '@/components/exams/OfficialItemList';
import { OwnTestList } from '@/components/exams/OwnTestList';
import { CARD, SECTION_TITLE } from '@/components/exams/ui';
import { useDuration } from '@/components/exams/useDuration';
import { Icon } from '@/components/primitives/Icon';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useMyAttempts, useMyTests } from '@/hooks/useCustomTests';
import {
  latestAttemptByTest,
  officialItemsForSkill,
  ownTestsForExam,
  ownTestsForSkill,
  parseView,
  type ExamView,
} from '@/lib/exams/overview';
import { findExam } from '@/lib/exams/registry';
import { isExamSkill, SKILLS, skillFormat, skillThemeVars } from '@/lib/exams/skills';
import type { ExamSkill, ExamSpec } from '@/lib/exams/types';

interface SkillSearch {
  variant?: string;
  view?: ExamView;
}

export const Route = createFileRoute('/_authed/exams/$examId/$skill')({
  validateSearch: (search: Record<string, unknown>): SkillSearch => ({
    variant: typeof search.variant === 'string' ? search.variant : undefined,
    view: parseView(search.view),
  }),
  beforeLoad: ({ params }) => {
    const exam = findExam(params.examId);
    if (!exam || !isExamSkill(params.skill)) throw notFound();
    if (!exam.variants.some((v) => v.sections.some((s) => s.skill === params.skill))) throw notFound();
  },
  component: SkillPage,
});

function SkillPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const duration = useDuration();
  const params = Route.useParams();
  const search = Route.useSearch();
  const exam = findExam(params.examId)!;
  const skill = params.skill as ExamSkill;
  const variant = exam.variants.find((v) => v.id === search.variant) ?? exam.variants[0];
  const view: ExamView = search.view ?? 'general';
  const format = skillFormat(variant, skill);

  const searchFor = (variantId: string, nextView: ExamView): SkillSearch => ({
    ...(variantId !== exam.variants[0].id ? { variant: variantId } : {}),
    ...(nextView === 'own' ? { view: 'own' as const } : {}),
  });

  const subtitle = [
    exam.variants.length > 1 ? `${exam.name} ${variant.title}` : exam.name,
    format ? duration(format.minutes) : null,
    format
      ? format.questions > 0
        ? t('exams.items', { count: format.questions })
        : t('exams.tasks', { count: format.tasks })
      : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

  return (
    <ContentContainer fluid>
      <div className="flex flex-col gap-8" style={skillThemeVars(skill)}>
        <ExamPageHeader
          exam={exam}
          variant={variant}
          view={view}
          title={t(SKILLS[skill].labelKey)}
          subtitle={subtitle}
          backLabel={exam.name}
          onBack={() =>
            void navigate({ to: '/exams/$examId', params: { examId: exam.id }, search: searchFor(variant.id, view) })
          }
          onVariant={(id) =>
            void navigate({
              to: '/exams/$examId/$skill',
              params: { examId: exam.id, skill },
              search: searchFor(id, view),
              replace: true,
            })
          }
          onView={(next) =>
            void navigate({
              to: '/exams/$examId/$skill',
              params: { examId: exam.id, skill },
              search: searchFor(variant.id, next),
              replace: true,
            })
          }
        />

        {view === 'own' ? (
          <OwnSkillList exam={exam} skill={skill} />
        ) : format ? (
          <OfficialItemList
            key={variant.id}
            exam={exam}
            variant={variant}
            items={officialItemsForSkill(exam.id, variant.id, skill)}
          />
        ) : (
          <p className="text-[15px] font-medium text-(--color-muted-text)">{t('exams.page.notInVariant')}</p>
        )}
      </div>
    </ContentContainer>
  );
}

function OwnSkillList({ exam, skill }: { exam: ExamSpec; skill: ExamSkill }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tests = useMyTests();
  const attempts = useMyAttempts();
  const forSkill = ownTestsForSkill(ownTestsForExam(tests.data ?? [], exam), skill);
  const create = () => void navigate({ to: '/exams/custom/new', search: { exam: exam.id, skill } });

  const createButton = (
    <button
      type="button"
      onClick={create}
      className="inline-flex h-11 items-center gap-2 rounded-full bg-(--skill-accent-soft) px-6 text-[14px] font-bold text-(--skill-accent-text) transition-[filter] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
    >
      <Icon name="plus" className="size-4" />
      {t('exams.page.createTest')}
    </button>
  );

  if (tests.isPending) {
    return <p className="text-[15px] font-medium text-(--color-muted-text)">{t('exams.custom.loading')}</p>;
  }
  if (tests.isError) {
    return (
      <p role="alert" className="text-[15px] font-semibold text-(--color-cs-red)">
        {t('exams.custom.unavailable')}
      </p>
    );
  }
  if (forSkill.length === 0) {
    return (
      <div className={`${CARD} flex flex-col items-center gap-3 py-10 text-center`}>
        <Icon name={SKILLS[skill].icon} className="size-9 text-(--skill-accent)" />
        <p className={SECTION_TITLE}>{t('exams.page.noTestsYet')}</p>
        {createButton}
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex justify-end">{createButton}</div>
      <OwnTestList tests={forSkill} latest={latestAttemptByTest(attempts.data ?? [])} />
    </section>
  );
}
