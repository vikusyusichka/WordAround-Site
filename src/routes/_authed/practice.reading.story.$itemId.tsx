/* Story session — /practice/reading/story/$itemId. Per chapter: read →
   optional questions (≤6, mainIdea focus) → chapter score → choices → next
   chapter generation. Short stories end after chapter 1; infinite stories
   end via the End Story button. Web port of StorySessionView. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { MobileBackButton } from '@/components/shell/MobileBackButton';
import { PageHeader } from '@/components/shell/PageHeader';
import { ReadingModePage } from '@/components/reading/ReadingModePage';
import { ReadingQuestionSection } from '@/components/reading/ReadingQuestionSection';
import { GrammarNotesEmptyState } from '@/components/grammar/GrammarNotesEmptyState';
import { useReadingItemsQuery, useSaveReadingItem } from '@/hooks/useReadingItems';
import { useUid } from '@/hooks/useUid';
import { generateReadingQuestions, type ReadingQuestion } from '@/lib/readingQuestionService';
import { logActivity } from '@/lib/activity/activityStore';
import { recordPractice } from '@/lib/dailyPracticeStats';
import { readingParagraphs } from '@/lib/readingTextAnalyzer';
import { scoreReadingSession } from '@/lib/readingScoring';
import {
  generateChapter,
  storyItemFromSession,
  storyProgress,
  storySessionFromItem,
  type StoryChapter,
} from '@/lib/storyMode';
import type { ReadingLibraryItem } from '@/lib/models';
import { storyChapterNeedsAI } from '@/lib/premium/allowance';
import { allowAI, countAI } from '@/stores/premiumStore';
import { AllowanceHint } from '@/components/premium/AllowanceHint';

export const Route = createFileRoute('/_authed/practice/reading/story/$itemId')({
  component: StorySessionScreen,
});

type ChapterPhase = 'reading' | 'questions' | 'choices';

function StorySessionScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const uid = useUid();
  const { itemId } = Route.useParams();
  const { data: items, isLoading, isError } = useReadingItemsQuery('story-mode');
  const item = items?.find((i) => i.id === itemId);

  if (isLoading) {
    return (
      <ReadingModePage mode="story">
        <p className="py-16 text-center text-[15px] font-medium text-(--color-text-secondary)">
          {t('reading.loading')}
        </p>
      </ReadingModePage>
    );
  }
  /* "Not found" would tell the reader a story they are in the middle of was
     deleted, when the network simply blinked. */
  if (isError) {
    return (
      <ReadingModePage mode="story">
        <p role="alert" className="py-16 text-center text-[15px] font-medium text-(--color-cs-red)">
          {t('reading.loadError')}
        </p>
      </ReadingModePage>
    );
  }
  if (!item || !uid) {
    return (
      <ReadingModePage mode="story">
        <p role="alert" className="py-16 text-center text-[15px] font-medium text-(--color-cs-red)">
          {t('reading.notFound')}
        </p>
      </ReadingModePage>
    );
  }
  return <StorySession key={item.id} itemSnapshot={item} uid={uid} onExit={() => void navigate({ to: '/practice/reading/story' })} />;
}

function StorySession({
  itemSnapshot,
  uid,
  onExit,
}: {
  itemSnapshot: ReadingLibraryItem;
  uid: string;
  onExit: () => void;
}) {
  const { t } = useTranslation();
  const saveItem = useSaveReadingItem();
  const initial = useMemo(() => storySessionFromItem(itemSnapshot), [itemSnapshot]);

  const [chapters, setChapters] = useState<StoryChapter[]>(initial.chapters);
  const [phase, setPhase] = useState<ChapterPhase>('reading');
  const [questions, setQuestions] = useState<ReadingQuestion[]>([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isGeneratingNext, setIsGeneratingNext] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [storyEnded, setStoryEnded] = useState(false);

  /* iOS times each chapter's reading and banks it on completion
     (StorySessionViewModel.completeChapter). The clock restarts whenever a
     new chapter opens in the reading phase. */
  const chapterStartedAtRef = useRef(Date.now());
  const readingSecondsRef = useRef(0);

  const config = initial.config;
  const chapter = chapters[chapters.length - 1];
  const progress = storyProgress(chapters, config.storyLength, storyEnded);

  const persist = (nextChapters: StoryChapter[], ended = storyEnded) => {
    const updated = storyItemFromSession({
      existingItem: itemSnapshot,
      ownerUID: uid,
      config,
      chapters: nextChapters,
      endedByUser: ended,
    });
    saveItem.mutate(updated);
  };

  const startQuestions = () => {
    readingSecondsRef.current = Math.max(
      1,
      Math.round((Date.now() - chapterStartedAtRef.current) / 1000),
    );
    const generated = generateReadingQuestions({
      content: chapter.text,
      title: t('reading.story.chapterN', { n: chapter.chapterIndex }),
      preview: chapter.text.slice(0, 160),
      focus: 'mainIdea',
      enabledTypes: [],
      maxQuestions: 6,
    });
    if (generated.length === 0) {
      completeChapter(undefined);
      return;
    }
    setQuestions(generated);
    setQuestionIndex(0);
    setAnswers({});
    setPhase('questions');
  };

  const completeChapter = (scorePercent: number | undefined) => {
    if (readingSecondsRef.current > 0) {
      recordPractice({
        skill: 'reading',
        value: readingSecondsRef.current,
        sourceModeID: 'story-mode',
      });
      logActivity({
        kind: 'story',
        refId: itemSnapshot.id,
        title: `${itemSnapshot.title} · ${t('reading.story.chapterN', { n: chapters.length })}`,
        durationSec: readingSecondsRef.current,
        percent: scorePercent,
      });
      readingSecondsRef.current = 0;
    }
    const updatedChapters = chapters.map((c, i) =>
      i === chapters.length - 1 ? { ...c, isCompleted: true, scorePercent } : c,
    );
    setChapters(updatedChapters);
    setPhase('choices');
    persist(updatedChapters);
  };

  const finishQuestions = () => {
    const result = scoreReadingSession({
      questions,
      answers,
      wordCount: 0,
      readingTimeSeconds: readingSecondsRef.current,
    });
    completeChapter(result.comprehensionPercent);
  };

  useEffect(() => {
    if (phase === 'reading') chapterStartedAtRef.current = Date.now();
  }, [phase, chapters.length]);

  const chooseNext = async (choiceLabel: string) => {
    if (isGeneratingNext) return;
    /* Chapters past the free ones each take an AI action, or a never-ending
       story would be unlimited AI behind one free story a day. */
    const needsAI = storyChapterNeedsAI(chapters.length);
    if (needsAI && !allowAI('ai')) return;
    setIsGeneratingNext(true);
    setGenError(null);
    const withChoice = chapters.map((c, i) =>
      i === chapters.length - 1 ? { ...c, madeChoiceLabel: choiceLabel } : c,
    );
    try {
      const next = await generateChapter(config, withChoice, choiceLabel);
      if (needsAI) countAI('ai');
      const nextChapters = [...withChoice, next];
      setChapters(nextChapters);
      setPhase('reading');
      persist(nextChapters);
    } catch {
      setGenError(t('reading.story.generateError'));
      setChapters(withChoice);
    } finally {
      setIsGeneratingNext(false);
    }
  };

  const endStory = () => {
    setStoryEnded(true);
    persist(chapters, true);
  };

  const question = questions[questionIndex];
  const selectedAnswer = question ? answers[question.id] : undefined;
  const isLastQuestion = questionIndex >= questions.length - 1;
  const isComplete = progress.isStoryComplete || storyEnded;

  return (
    <ReadingModePage mode="story">
      <PageHeader
        title={itemSnapshot.title}
        subtitle={
          progress.totalChaptersTarget > 0
            ? t('reading.story.chapterOf', {
                current: chapter?.chapterIndex ?? 1,
                total: progress.totalChaptersTarget,
              })
            : t('reading.story.chapterN', { n: chapter?.chapterIndex ?? 1 })
        }
      />

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <MobileBackButton label={t('reading.story.title')} onClick={onExit} />

        {!chapter && (
          <GrammarNotesEmptyState title={t('reading.notFound')} body="" />
        )}

        {/* Progress bar */}
        {chapter && (
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-(--reading-accent-soft)">
            <div
              className="h-full rounded-full bg-(--reading-accent) transition-[width]"
              style={{ width: `${Math.max(progress.overallProgress * 100, 4)}%` }}
            />
          </div>
        )}

        {chapter && isComplete && (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-(--color-surface) bg-(--color-surface)/95 p-6 shadow-[0_4px_10px_rgba(0,0,0,0.045)]">
            <span className="text-[22px] font-extrabold text-(--color-primary-blue-dark)">
              {t('reading.story.completeTitle')}
            </span>
            <p className="text-center text-[14px] font-medium text-(--color-text-secondary)">
              {t('reading.story.completeBody', { count: progress.completedChapters })}
            </p>
            <button
              type="button"
              onClick={onExit}
              className="h-11 rounded-2xl bg-(--color-primary-blue-solid) px-6 text-[14px] font-semibold text-white shadow-[0_8px_14px_color-mix(in_srgb,var(--color-primary-blue-solid)_22%,transparent)]"
            >
              {t('reading.story.backToStories')}
            </button>
          </div>
        )}

        {chapter && !isComplete && phase === 'reading' && (
          <>
            <div className="flex flex-col gap-2 rounded-3xl border border-(--color-surface) bg-(--color-surface)/95 p-5 shadow-[0_4px_10px_rgba(0,0,0,0.045)] md:p-6">
              <span className="w-fit rounded-full bg-(--reading-accent-soft) px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-(--reading-accent-text)">
                {t('reading.story.chapterN', { n: chapter.chapterIndex })}
              </span>
              {readingParagraphs(chapter.text).map((paragraph, i) => (
                <p key={i} className="text-[16px] font-medium leading-relaxed text-(--color-primary-blue-dark)">
                  {paragraph}
                </p>
              ))}
            </div>
            <button
              type="button"
              onClick={startQuestions}
              className="h-12 w-full rounded-2xl bg-(--color-primary-blue-solid) text-[15px] font-semibold text-white shadow-[0_8px_14px_color-mix(in_srgb,var(--color-primary-blue-solid)_22%,transparent)] transition-transform hover:brightness-105 active:scale-[0.98]"
            >
              {t('reading.session.startQuestions')}
            </button>
          </>
        )}

        {chapter && !isComplete && phase === 'questions' && question && (
          <>
            <ReadingQuestionSection
              question={question}
              index={questionIndex}
              total={questions.length}
              selectedAnswer={selectedAnswer}
              showHints={false}
              onSelect={(answer) => setAnswers((prev) => ({ ...prev, [question.id]: answer }))}
            />
            <button
              type="button"
              disabled={selectedAnswer === undefined}
              onClick={() =>
                isLastQuestion ? finishQuestions() : setQuestionIndex((i) => i + 1)
              }
              className="h-12 w-full rounded-2xl bg-(--color-primary-blue-solid) text-[15px] font-semibold text-white shadow-[0_8px_14px_color-mix(in_srgb,var(--color-primary-blue-solid)_22%,transparent)] transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
            >
              {isLastQuestion ? t('reading.session.finish') : t('reading.session.next')}
            </button>
          </>
        )}

        {chapter && !isComplete && phase === 'choices' && (
          <div className="flex flex-col gap-3">
            {chapter.scorePercent !== undefined && (
              <div className="flex items-center justify-between rounded-2xl border border-(--color-surface) bg-(--color-surface)/95 px-4 py-3 shadow-[0_4px_10px_rgba(0,0,0,0.045)]">
                <span className="text-[14px] font-semibold text-(--color-text-secondary)">
                  {t('reading.story.chapterScore')}
                </span>
                <span className="text-[18px] font-extrabold text-(--color-primary-blue-dark)">
                  {Math.round(chapter.scorePercent)}%
                </span>
              </div>
            )}

            {chapter.choices.length > 0 ? (
              <>
                <h3 className="text-[16px] font-bold text-(--color-primary-blue-dark)">
                  {t('reading.story.whatNext')}
                </h3>
                {chapter.choices.map((choice) => (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={isGeneratingNext}
                    onClick={() => void chooseNext(choice.label)}
                    className="flex items-center justify-between rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 py-3 text-left text-[15px] font-semibold text-(--color-primary-blue-dark) transition-colors hover:border-(--reading-accent)/40 disabled:opacity-60"
                  >
                    {choice.label}
                    <span className="text-(--reading-accent)">→</span>
                  </button>
                ))}
                {storyChapterNeedsAI(chapters.length) && (
                  <AllowanceHint kind="ai" textKey="premium.hint.storyChapters" />
                )}
                {isGeneratingNext && (
                  <p className="text-center text-[14px] font-medium text-(--color-text-secondary)">
                    {t('reading.story.generatingNext')}
                  </p>
                )}
                {genError && (
                  <p role="alert" className="text-[14px] font-semibold text-(--color-cs-red)">
                    {genError}
                  </p>
                )}
                {config.storyLength === 'infinite' && (
                  <button
                    type="button"
                    onClick={endStory}
                    className="h-11 w-full rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) text-[14px] font-semibold text-(--color-cs-text-muted) transition-colors hover:bg-(--color-hover-wash)"
                  >
                    {t('reading.story.endStory')}
                  </button>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-3xl border border-(--color-surface) bg-(--color-surface)/95 p-6 shadow-[0_4px_10px_rgba(0,0,0,0.045)]">
                <span className="text-[22px] font-extrabold text-(--color-primary-blue-dark)">
                  {t('reading.story.completeTitle')}
                </span>
                <button
                  type="button"
                  onClick={onExit}
                  className="h-11 rounded-2xl bg-(--color-primary-blue-solid) px-6 text-[14px] font-semibold text-white shadow-[0_8px_14px_color-mix(in_srgb,var(--color-primary-blue-solid)_22%,transparent)]"
                >
                  {t('reading.story.backToStories')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </ReadingModePage>
  );
}
