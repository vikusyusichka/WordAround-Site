import { useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { FromTeacherCard } from '@/components/assignments/FromTeacherCard';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { DailyGoalCard } from '@/components/home/DailyGoalCard';
import { HomeQuickBar } from '@/components/home/HomeQuickBar';
import { LastNoteCard } from '@/components/home/LastNoteCard';
import { ProgressCard } from '@/components/home/ProgressCard';
import { SkillProgressGrid } from '@/components/home/SkillProgressGrid';
import { StatCard } from '@/components/home/StatCard';
import { progressScopeFor, useCardProgress } from '@/hooks/useCardProgress';
import { useStreak } from '@/hooks/useDailyProgress';
import { useGrammarTopicsQuery } from '@/hooks/useGrammarTopics';
import { useSetsQuery } from '@/hooks/useSets';
import { progressCounts } from '@/lib/cardProgress';
import { recentlyOpenedNotes } from '@/lib/grammarRecommendations';
import { STREAK_CARD } from '@/lib/homeTypes';
import { lastOpenedSetId } from '@/lib/recentSets';
import type { FlashcardSet } from '@/lib/models';
import { mapSetToPreview } from '@/lib/setPreview';

export const Route = createFileRoute('/_authed/home')({
  component: HomeDashboard,
});

/* Web dashboard, read top to bottom: what you decided to do today, then how
   today is going across the four blocks, then the two things you can pick up
   again. The full set list lives on /sets — repeating it here just pushed the
   useful parts off screen.

   Every card is live; nothing on this screen is a placeholder. */
function HomeDashboard() {
  const { t } = useTranslation();
  const { data: sets, isLoading, isError, refetch } = useSetsQuery();
  const streak = useStreak();

  /* Changing the goal changes what the progress cards count against; the
     bump remounts them so they re-read it. */
  const [goalVersion, setGoalVersion] = useState(0);

  const lastId = lastOpenedSetId();
  const continueSet = sets?.find((s) => s.id === lastId) ?? sets?.[0];
  /* The last note is remembered in this browser, so it is only offered once
     this account's own topics have loaded and the note's topic is one of them
     — never a title from storage that the account cannot open (QA: after a
     switch of account the student saw the teacher's note). */
  const { data: topics } = useGrammarTopicsQuery();
  const remembered = recentlyOpenedNotes()[0] ?? null;
  const lastNote =
    remembered && topics?.some((topic) => topic.id === remembered.topicId) ? remembered : null;

  /* Two cards side by side only when there are two — a lone half-width card
     in an empty row reads as something failed to load. */
  const pickUpColumns = continueSet && lastNote ? 'lg:grid-cols-2' : '';

  return (
    <ContentContainer fluid>
      {/* On a computer: "Home" on the left, the Discover search and the My
          stats / Classes icons on the right. On a phone those live in the top
          bar instead (MobileNav), and the heading is only for screen readers. */}
      <div className="lg:mb-7 lg:flex lg:items-center lg:justify-between lg:gap-8">
        <h1 className="sr-only lg:not-sr-only lg:shrink-0 lg:text-[34px] lg:font-bold lg:text-(--color-primary-blue-dark)">
          {t('nav.home')}
        </h1>
        <div className="hidden lg:flex lg:w-full lg:max-w-[560px]">
          <HomeQuickBar />
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:gap-7">
        {/* Work a teacher set — only for someone in a class with work set. */}
        <FromTeacherCard />

        {/* Today's intention, and how many days in a row it has been kept:
            two squares side by side on a phone, the goal wide beside a narrow
            streak on a computer. The goal card sets the square (it can grow
            past it if its words need more room); the streak stretches to
            match, so the pair always lines up. */}
        <div className="grid grid-cols-2 gap-3 max-lg:order-2 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-5">
          <DailyGoalCard
            className="aspect-square sm:aspect-auto"
            onChange={() => setGoalVersion((v) => v + 1)}
          />
          <StatCard item={{ ...STREAK_CARD, value: String(streak) }} />
        </div>

        <SkillProgressGrid key={goalVersion} className="max-lg:order-3" />

        {/* Only this row depends on Firestore — the goal, the streak and the
            four progress cards read local data and stay up whatever the network
            is doing. So the two states live here rather than over the page.

            On a phone it comes straight after the teacher's work, above the
            big goal and progress cards: picking up where you left off is the
            likeliest thing to do, and it should not need a scroll (QA). */}
        {isLoading ? (
          <div
            aria-hidden
            className="h-[116px] animate-pulse rounded-3xl bg-(--color-surface)/70 max-lg:order-1"
          />
        ) : isError ? (
          <div className="flex flex-col items-start gap-3 rounded-3xl border border-(--color-surface)/80 bg-(--color-surface)/70 px-6 py-6 max-lg:order-1">
            <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
              {t('home.loadError')}
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-full bg-(--color-primary-blue-solid) px-5 py-2 text-[14px] font-semibold text-white"
            >
              {t('home.retry')}
            </button>
          </div>
        ) : (
          (continueSet || lastNote) && (
            <div className={`grid gap-4 max-lg:order-1 lg:gap-5 ${pickUpColumns}`}>
              {continueSet && <ContinueLearningCard set={continueSet} />}
              {lastNote && <LastNoteCard note={lastNote} />}
            </div>
          )
        )}
      </div>
    </ContentContainer>
  );
}

/* The set to pick up again, counted the way the set page counts it: Mastered
   cards out of all of them. Reads the same progress cache as the set page and
   Memorize, so a finished round shows here at once.

   Until that progress has been read the count is left blank: counting the
   empty "nothing read yet" as 0 showed "0 / 1" after every reload, then
   jumped to the real number (QA). */
function ContinueLearningCard({ set }: { set: FlashcardSet }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { statuses, isLoading } = useCardProgress(set.id, progressScopeFor(set));
  const mastered = progressCounts(set.cards, statuses).mastered;
  const preview = mapSetToPreview(set, t('sets.cardCount', { count: set.cards.length }), mastered);
  /* The card prints the unit as given; the mapper's is the English fallback. */
  const item = { ...preview, unit: t('sets.cardsUnit', { count: preview.totalValue }) };
  /* Every card learned: "Continue learning" on a 1/1 set left a newcomer
     unsure what was left to do (QA). It says review instead. */
  const allLearned = !isLoading && set.cards.length > 0 && mastered >= set.cards.length;
  return (
    <ProgressCard
      item={item}
      layout="action"
      title={allLearned ? t('home.reviewSet') : t('home.continueLearning')}
      subtitle={preview.title}
      actionSystemName="arrow.right"
      pending={isLoading}
      onClick={() => void navigate({ to: '/sets/$id', params: { id: set.id } })}
    />
  );
}
