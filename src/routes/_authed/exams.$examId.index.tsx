/* One exam — /exams/$examId?variant=…&view=general|own.

   General: a tile per skill (format, how many official practice items are
   done, last band, Continue → /exams/$examId/$skill), the newest results,
   then the score entry form, goal and progress.
   Own: the same tiles over the learner's own tests for this exam (tests
   with no skill under "Mixed"), their newest attempts, and the goal.

   Variant and view live in the URL, so a reload or a shared link lands on
   the same page. */
import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { ExamPageHeader } from '@/components/exams/ExamPageHeader';
import { ExamGoalCard, ExamHistoryCard } from '@/components/exams/ExamProgress';
import { OwnTestList } from '@/components/exams/OwnTestList';
import { RecentResults } from '@/components/exams/RecentResults';
import { ScoreEntryCard } from '@/components/exams/ScoreEntryCard';
import { SkillTile } from '@/components/exams/SkillTile';
import { SECTION_TITLE } from '@/components/exams/ui';
import { Icon } from '@/components/primitives/Icon';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useMyAttempts, useMyTests } from '@/hooks/useCustomTests';
import { useExamAttempts, useItemStatuses } from '@/hooks/useExams';
import { examAccent } from '@/lib/exams/display';
import {
  latestAttemptByTest,
  latestOwnScore,
  latestSkillScore,
  officialItemsForSkill,
  officialProgress,
  officialResults,
  ownProgress,
  ownResults,
  ownTestsForExam,
  ownTestsForSkill,
  parseView,
  type ExamView,
} from '@/lib/exams/overview';
import { findExam } from '@/lib/exams/registry';
import { accentThemeVars, variantSkills } from '@/lib/exams/skills';
import type { ExamSkill, ExamSpec, ExamVariant } from '@/lib/exams/types';

interface ExamSearch {
  variant?: string;
  view?: ExamView;
}

export const Route = createFileRoute('/_authed/exams/$examId/')({
  validateSearch: (search: Record<string, unknown>): ExamSearch => ({
    variant: typeof search.variant === 'string' ? search.variant : undefined,
    view: parseView(search.view),
  }),
  beforeLoad: ({ params }) => {
    if (!findExam(params.examId)) throw notFound();
  },
  component: ExamPage,
});

function ExamPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { examId } = Route.useParams();
  const search = Route.useSearch();
  const exam = findExam(examId)!;
  const variant = exam.variants.find((v) => v.id === search.variant) ?? exam.variants[0];
  const view: ExamView = search.view ?? 'general';

  /* Only non-default values go in the URL. */
  const searchFor = (variantId: string, nextView: ExamView): ExamSearch => ({
    ...(variantId !== exam.variants[0].id ? { variant: variantId } : {}),
    ...(nextView === 'own' ? { view: 'own' as const } : {}),
  });

  return (
    <ContentContainer fluid>
      <div className="flex flex-col gap-8">
        <ExamPageHeader
          exam={exam}
          variant={variant}
          view={view}
          title={exam.name}
          subtitle={exam.fullName}
          backLabel={t('exams.back')}
          onBack={() => void navigate({ to: '/exams' })}
          onVariant={(id) =>
            void navigate({ to: '/exams/$examId', params: { examId }, search: searchFor(id, view), replace: true })
          }
          onView={(next) =>
            void navigate({ to: '/exams/$examId', params: { examId }, search: searchFor(variant.id, next), replace: true })
          }
        />

        {view === 'own' ? (
          <OwnView exam={exam} variant={variant} search={searchFor(variant.id, 'own')} />
        ) : (
          <GeneralView exam={exam} variant={variant} search={searchFor(variant.id, 'general')} />
        )}

        <p className="text-[13px] font-medium leading-relaxed text-(--color-muted-text)">
          {t('exams.disclaimer', { owner: exam.owner })}{' '}
          <a
            href={exam.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-(--color-primary-blue) underline-offset-2 hover:underline"
          >
            {t('exams.officialSite')}
          </a>
        </p>
      </div>
    </ContentContainer>
  );
}

interface ViewProps {
  exam: ExamSpec;
  variant: ExamVariant;
  search: ExamSearch;
}

const TILE_GRID = 'grid gap-4 sm:grid-cols-2 lg:gap-5';

function GeneralView({ exam, variant, search }: ViewProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const attempts = useExamAttempts(exam.id);
  const statuses = useItemStatuses(exam.id);
  const mine = attempts.data ?? [];
  const { accent } = examAccent(exam.id);

  return (
    <>
      <div className={TILE_GRID}>
        {variantSkills(variant).map((skill) => (
          <SkillTile
            key={skill}
            skill={skill}
            variant={variant}
            progress={officialProgress(officialItemsForSkill(exam.id, variant.id, skill), statuses.data)}
            last={latestSkillScore(mine, variant, skill)}
            lastLabel={t('exams.page.lastBand')}
            onContinue={() =>
              void navigate({ to: '/exams/$examId/$skill', params: { examId: exam.id, skill }, search })
            }
          />
        ))}
      </div>

      <RecentResults
        entries={officialResults(mine, variant)}
        accent={accent}
        noSkillLabel={t('exams.page.recent.overall')}
        untitled={t('exams.history.officialTest')}
        emptyText={t('exams.history.empty')}
        isError={attempts.isError}
      />

      <ScoreEntryCard key={variant.id} exam={exam} variant={variant} />

      <div className="grid gap-4 lg:grid-cols-2">
        <ExamGoalCard exam={exam} variant={variant} />
        <ExamHistoryCard exam={exam} variant={variant} />
      </div>
    </>
  );
}

function OwnView({ exam, variant, search }: ViewProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tests = useMyTests();
  const attempts = useMyAttempts();
  const { accent } = examAccent(exam.id);
  const examTests = ownTestsForExam(tests.data ?? [], exam);
  const latest = latestAttemptByTest(attempts.data ?? []);
  const mixed = ownTestsForSkill(examTests, null);

  const create = (skill?: ExamSkill) =>
    void navigate({ to: '/exams/custom/new', search: { exam: exam.id, ...(skill ? { skill } : {}) } });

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

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] font-medium text-(--color-muted-text)">
          {t('exams.page.ownIntro', { exam: exam.name })}
        </p>
        <button
          type="button"
          onClick={() => create()}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-(--color-surface-border) bg-(--color-surface-card) px-5 text-[14px] font-bold text-(--color-primary-blue-dark) transition-colors hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          <Icon name="plus" className="size-4" />
          {t('exams.page.createTest')}
        </button>
      </div>

      <div className={TILE_GRID}>
        {variantSkills(variant).map((skill) => {
          const forSkill = ownTestsForSkill(examTests, skill);
          return (
            <SkillTile
              key={skill}
              skill={skill}
              variant={variant}
              progress={ownProgress(forSkill, latest)}
              last={latestOwnScore(forSkill, latest)}
              lastLabel={t('exams.page.lastScore')}
              empty={forSkill.length === 0 ? { onCreate: () => create(skill) } : undefined}
              onContinue={() =>
                void navigate({ to: '/exams/$examId/$skill', params: { examId: exam.id, skill }, search })
              }
            />
          );
        })}
      </div>

      {mixed.length > 0 && (
        <section className="flex flex-col gap-3" style={accentThemeVars(accent, accent)}>
          <div className="flex flex-col gap-0.5">
            <h2 className={SECTION_TITLE}>{t('exams.page.mixed')}</h2>
            <p className="text-[13px] font-medium text-(--color-muted-text)">{t('exams.page.mixedHint')}</p>
          </div>
          <OwnTestList tests={mixed} latest={latest} />
        </section>
      )}

      <RecentResults
        entries={ownResults(attempts.data ?? [], examTests)}
        accent={accent}
        noSkillLabel={t('exams.page.mixed')}
        untitled={t('exams.custom.anonymous')}
        emptyText={t('exams.custom.historyEmpty')}
        isError={attempts.isError}
      />

      <ExamGoalCard exam={exam} variant={variant} />
    </>
  );
}
