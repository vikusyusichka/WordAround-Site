/* Memorize — full-screen, in the set's colours, laid out like the full-screen
   flashcard (ExpandedCard): close on the left, the session's progress across
   the top, the card in the middle.

   Keys: 1–4 pick an option, Enter submits a typed answer / continues / opens
   the next round. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  ArrowClockwise,
  Check,
  Confetti,
  GearSix,
  SpeakerHigh,
  Warning,
  X,
} from '@phosphor-icons/react';

import { MemorizeSettingsSheet } from '@/components/memorize/MemorizeSettingsSheet';
import type { Memorize } from '@/hooks/useMemorize';
import {
  accuracy,
  hardCardIds,
  learnedCount,
  sessionProgress,
  stillLearningThisRound,
  type MemorizeState,
} from '@/lib/memorizeSession';
import type { Flashcard, FlashcardSet } from '@/lib/models';
import { isTypingTarget } from '@/lib/studyKeys';
import type { SetTheme } from '@/lib/setColors';

interface MemorizeScreenProps {
  set: FlashcardSet;
  theme: SetTheme;
  memorize: Memorize;
  onExit: () => void;
}

const fade = (color: string, percent: number) =>
  `color-mix(in srgb, ${color} ${percent}%, transparent)`;

export const MemorizeScreen = ({ set, theme, memorize: m, onExit }: MemorizeScreenProps) => {
  const { t } = useTranslation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const session = m.session;

  /* The page behind must not scroll while this covers it. */
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  /* 1–4 and Enter. A focused button answers Enter itself, and a text field
     submits its own form, so neither is handled twice here. */
  useEffect(() => {
    if (settingsOpen || m.mode !== 'active' || !session) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (e.key === 'Enter') {
        if (isTypingTarget(target) || target?.tagName === 'BUTTON') return;
        if (session.phase === 'feedback') {
          e.preventDefault();
          m.next();
        } else if (session.phase === 'roundSummary') {
          e.preventDefault();
          m.nextRound();
        }
        return;
      }
      if (isTypingTarget(target)) return;
      if (session.phase === 'question' && m.question?.stage === 'choice' && /^[1-4]$/.test(e.key)) {
        const option = m.question.options[Number(e.key) - 1];
        if (option !== undefined) {
          e.preventDefault();
          m.submit(option);
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [settingsOpen, m, session]);

  const total = session?.order.length ?? 0;
  const learned = session ? learnedCount(session) : 0;

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex flex-col overflow-y-auto"
      style={{ background: theme.screenBackground }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col px-4 pt-4 pb-8 sm:px-6 lg:pt-8">
        {/* Top bar */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            aria-label={t('memorize.exit')}
            className="grid size-11 shrink-0 place-items-center rounded-full shadow-[0_5px_10px_rgba(0,0,0,0.06)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none lg:size-12"
            style={{ background: theme.fieldBackground, color: theme.titleColor }}
          >
            <X size={16} weight="bold" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 className="truncate text-[18px] font-bold lg:text-[22px]" style={{ color: theme.titleColor }}>
              {t('memorize.title')}
            </h1>
            <span className="truncate text-[13px] font-semibold" style={{ color: theme.mutedTextColor }}>
              {set.title}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label={t('memorize.settings.title')}
            className="grid size-11 shrink-0 place-items-center rounded-full shadow-[0_5px_10px_rgba(0,0,0,0.06)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none lg:size-12"
            style={{ background: theme.fieldBackground, color: theme.titleColor }}
          >
            <GearSix size={18} weight="bold" />
          </button>
        </div>

        {session && m.mode === 'active' && (
          <div className="mt-5 flex items-center gap-3">
            <span
              className="shrink-0 rounded-full px-3 py-1 text-[13px] font-bold tabular-nums"
              style={{ background: theme.fieldBackground, color: theme.mutedTextColor }}
            >
              {t('memorize.roundLabel', { round: session.round })}
            </span>
            <span
              role="progressbar"
              aria-label={t('memorize.progressLabel')}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={learned}
              className="h-3 flex-1 overflow-hidden rounded-full"
              style={{ background: theme.softAccent }}
            >
              <span
                className="block h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${Math.round(sessionProgress(session) * 100)}%`,
                  background: theme.accent,
                }}
              />
            </span>
            <span className="shrink-0 text-[13px] font-bold tabular-nums" style={{ color: theme.mutedTextColor }}>
              {t('memorize.learnedOf', { learned, total })}
            </span>
          </div>
        )}

        <div className="flex flex-1 flex-col justify-center py-6">
          {m.mode === 'loading' && (
            <p className="text-center text-[15px] font-medium" style={{ color: theme.mutedTextColor }}>
              {t('sets.loading')}
            </p>
          )}

          {m.mode === 'resume' && m.savedSession && (
            <Panel theme={theme}>
              <h2 className="text-[24px] font-bold lg:text-[28px]" style={{ color: theme.titleColor }}>
                {t('memorize.resume.title')}
              </h2>
              <p className="text-[15px] font-semibold" style={{ color: theme.mutedTextColor }}>
                {t('memorize.resume.body', {
                  round: m.savedSession.round,
                  learned: learnedCount(m.savedSession),
                  total: m.savedSession.order.length,
                })}
              </p>
              <div className="flex w-full flex-col gap-3 sm:flex-row">
                <PrimaryButton theme={theme} onClick={m.resume} autoFocus>
                  {t('memorize.resume.continue')}
                </PrimaryButton>
                <SecondaryButton theme={theme} onClick={m.startOver}>
                  {t('memorize.resume.startOver')}
                </SecondaryButton>
              </div>
            </Panel>
          )}

          {m.mode === 'empty' && (
            <Panel theme={theme}>
              <h2 className="text-[24px] font-bold" style={{ color: theme.titleColor }}>
                {set.cards.length === 0 ? t('memorize.empty.noCards') : t('memorize.empty.allMastered')}
              </h2>
              {set.cards.length > 0 && (
                <p className="text-[15px] font-semibold" style={{ color: theme.mutedTextColor }}>
                  {t('memorize.empty.allMasteredBody')}
                </p>
              )}
              <div className="flex w-full flex-col gap-3 sm:flex-row">
                {set.cards.length > 0 && (
                  <PrimaryButton
                    theme={theme}
                    onClick={() => m.applySettings({ ...m.settings, includeMastered: true })}
                  >
                    {t('memorize.empty.includeMastered')}
                  </PrimaryButton>
                )}
                <SecondaryButton theme={theme} onClick={onExit}>
                  {t('memorize.backToSet')}
                </SecondaryButton>
              </div>
            </Panel>
          )}

          {m.mode === 'active' && session && (session.phase === 'question' || session.phase === 'feedback') && (
            <QuestionView m={m} session={session} theme={theme} />
          )}

          {m.mode === 'active' && session?.phase === 'roundSummary' && (
            <RoundSummary session={session} cardsById={m.cardsById} theme={theme} onNext={m.nextRound} />
          )}

          {m.mode === 'active' && session?.phase === 'finished' && (
            <FinishView
              session={session}
              cardsById={m.cardsById}
              theme={theme}
              onPracticeHard={m.practiceHard}
              onStartOver={m.startOver}
              onExit={onExit}
            />
          )}
        </div>
      </div>

      {settingsOpen && (
        <MemorizeSettingsSheet
          settings={m.settings}
          theme={theme}
          hasProgress={m.mode === 'active' && (session?.answers ?? 0) > 0}
          onSave={m.applySettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </motion.div>
  );
};

// MARK: - Question

const QuestionView = ({ m, session, theme }: { m: Memorize; session: MemorizeState; theme: SetTheme }) => {
  const { t } = useTranslation();
  const question = m.question;
  const feedback = session.phase === 'feedback' ? session.feedback : null;
  if (!question || !m.card) return null;

  const isChoice = question.stage === 'choice';
  const answerSide = session.direction === 'wordToTranslation' ? 'translation' : 'word';
  const instruction = t(`memorize.instruction.${question.stage}.${answerSide}`);
  /* Remount per question so the typing field is empty and focused each time. */
  const questionKey = `${session.round}:${session.answers}:${question.cardId}:${question.stage}`;

  return (
    <div className="flex flex-col gap-5">
      <div
        className="relative flex min-h-[200px] flex-col items-center justify-center gap-3 rounded-[30px] px-6 py-10 text-center lg:min-h-[240px] lg:rounded-[38px]"
        style={{
          background: theme.previewBackground,
          border: `6px solid ${fade('var(--color-surface)', 90)}`,
          boxShadow: `0 16px 28px ${theme.shadowColor}`,
        }}
      >
        <span
          className="rounded-full px-3 py-1 text-[12px] font-bold tracking-wide uppercase lg:text-[13px]"
          style={{ background: theme.softAccent, color: theme.accent }}
        >
          {instruction}
        </span>
        <span
          className="max-w-full text-[34px] leading-tight font-bold break-words lg:text-[46px]"
          style={{ color: theme.titleColor }}
        >
          {m.prompt}
        </span>
        <button
          type="button"
          onClick={m.speakPrompt}
          aria-label={t('study.speak')}
          className="absolute right-4 bottom-4 grid size-12 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none"
          style={{ color: theme.accent }}
        >
          <SpeakerHigh size={24} weight="fill" />
        </button>
      </div>

      {isChoice ? (
        <ChoiceOptions
          key={questionKey}
          options={question.options}
          expected={m.expected}
          feedback={feedback}
          theme={theme}
          onPick={m.submit}
        />
      ) : (
        <WrittenAnswer
          key={questionKey}
          feedback={feedback}
          theme={theme}
          onSubmit={m.submit}
        />
      )}

      {feedback && (
        <Verdict
          correct={feedback.correct}
          expected={m.expected}
          given={feedback.given}
          showGiven={!isChoice}
          theme={theme}
          onContinue={m.next}
          onOverrule={m.overrule}
        />
      )}
    </div>
  );
};

const ChoiceOptions = ({
  options,
  expected,
  feedback,
  theme,
  onPick,
}: {
  options: string[];
  expected: string;
  feedback: MemorizeState['feedback'];
  theme: SetTheme;
  onPick: (option: string) => void;
}) => (
  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
    {options.map((option, i) => {
      const isAnswer = option === expected;
      const isPicked = feedback?.given === option;
      let style: CSSProperties = {
        background: theme.sectionBackground,
        border: `1.5px solid ${fade(theme.softBorderColor, 90)}`,
        color: theme.titleColor,
      };
      if (feedback && isAnswer) {
        style = {
          background: 'var(--color-cs-green-preview)',
          border: '2px solid var(--color-cs-green)',
          color: 'var(--color-cs-green-title)',
        };
      } else if (feedback && isPicked) {
        style = {
          background: 'var(--color-cs-red-preview)',
          border: '2px solid var(--color-cs-red)',
          color: 'var(--color-cs-red-title)',
        };
      } else if (feedback) {
        style = { ...style, opacity: 0.55 };
      }
      return (
        <button
          key={`${i}-${option}`}
          type="button"
          disabled={feedback !== null}
          onClick={() => onPick(option)}
          className="flex min-h-[60px] items-center gap-3.5 rounded-[20px] px-4 py-3 text-left text-[17px] font-semibold shadow-[0_5px_10px_rgba(0,0,0,0.04)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none disabled:hover:translate-y-0 lg:text-[18px]"
          style={style}
        >
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-full text-[14px] font-bold"
            style={{ background: theme.softAccent, color: theme.accent }}
          >
            {i + 1}
          </span>
          <span className="min-w-0 flex-1 break-words">{option}</span>
        </button>
      );
    })}
  </div>
);

const WrittenAnswer = ({
  feedback,
  theme,
  onSubmit,
}: {
  feedback: MemorizeState['feedback'];
  theme: SetTheme;
  onSubmit: (given: string) => void;
}) => {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const borderColor = feedback
    ? feedback.correct
      ? 'var(--color-cs-green)'
      : 'var(--color-cs-red)'
    : fade(theme.softBorderColor, 95);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!feedback && value.trim()) onSubmit(value);
      }}
    >
      <input
        ref={inputRef}
        value={feedback ? feedback.given : value}
        onChange={(e) => setValue(e.target.value)}
        readOnly={feedback !== null}
        aria-label={t('memorize.typeAnswer')}
        placeholder={t('memorize.typeAnswer')}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className="h-[60px] w-full rounded-[20px] px-5 text-[18px] font-semibold outline-none"
        style={{
          background: theme.sectionBackground,
          border: `2px solid ${borderColor}`,
          color: theme.titleColor,
        }}
      />
      {!feedback && (
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => onSubmit('')}
            className="h-[52px] flex-1 rounded-2xl text-[15px] font-bold focus-visible:outline-none"
            style={{ background: theme.fieldBackground, color: theme.mutedTextColor }}
          >
            {t('memorize.dontKnow')}
          </button>
          <button
            type="submit"
            disabled={!value.trim()}
            className="h-[52px] flex-[2] rounded-2xl text-[16px] font-bold text-white transition-opacity focus-visible:outline-none disabled:opacity-45"
            style={{ background: theme.accent }}
          >
            {t('memorize.check')}
          </button>
        </div>
      )}
    </form>
  );
};

const Verdict = ({
  correct,
  expected,
  given,
  showGiven,
  theme,
  onContinue,
  onOverrule,
}: {
  correct: boolean;
  expected: string;
  given: string;
  showGiven: boolean;
  theme: SetTheme;
  onContinue: () => void;
  onOverrule: () => void;
}) => {
  const { t } = useTranslation();
  if (correct) {
    return (
      <div
        role="status"
        className="flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[16px] font-bold"
        style={{ background: 'var(--color-cs-green-preview)', color: 'var(--color-cs-green-title)' }}
      >
        <Check size={20} weight="bold" aria-hidden />
        {t('memorize.correct')}
      </div>
    );
  }
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-[22px] p-4"
      style={{
        background: 'var(--color-cs-red-preview)',
        border: `1.5px solid ${fade('var(--color-cs-red)', 40)}`,
      }}
    >
      <span className="flex items-center gap-2 text-[16px] font-bold" style={{ color: 'var(--color-cs-red-title)' }}>
        <Warning size={20} weight="bold" aria-hidden />
        {t('memorize.notQuite')}
      </span>
      <span className="text-[15px] font-semibold" style={{ color: theme.titleColor }}>
        {t('memorize.correctAnswer')}: <strong className="text-[17px]">{expected}</strong>
      </span>
      {showGiven && (
        <span className="text-[14px] font-medium" style={{ color: theme.mutedTextColor }}>
          {t('memorize.yourAnswer')}: {given.trim() ? given : t('memorize.noAnswer')}
        </span>
      )}
      <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
        <SecondaryButton theme={theme} onClick={onOverrule}>
          {t('memorize.iWasRight')}
        </SecondaryButton>
        <PrimaryButton theme={theme} onClick={onContinue} autoFocus>
          {t('memorize.continue')}
        </PrimaryButton>
      </div>
    </div>
  );
};

// MARK: - Round summary and finish

const WordList = ({
  title,
  ids,
  cardsById,
  theme,
  trailing,
}: {
  title: string;
  ids: string[];
  cardsById: Map<string, Flashcard>;
  theme: SetTheme;
  trailing?: (id: string) => ReactNode;
}) =>
  ids.length === 0 ? null : (
    <section className="flex w-full flex-col gap-2">
      <h3 className="text-[14px] font-bold" style={{ color: theme.mutedTextColor }}>
        {title} · {ids.length}
      </h3>
      <ul
        className="overflow-hidden rounded-[20px]"
        style={{ background: theme.sectionBackground, boxShadow: `0 6px 12px ${theme.shadowColor}` }}
      >
        {ids.map((id, i) => {
          const card = cardsById.get(id);
          if (!card) return null;
          return (
            <li
              key={id}
              className="flex items-center gap-3 px-4 py-3"
              style={i > 0 ? { borderTop: `1px solid ${fade(theme.borderColor, 30)}` } : undefined}
            >
              <span className="min-w-0 flex-1 truncate text-[15px] font-bold" style={{ color: theme.titleColor }}>
                {card.word}
              </span>
              <span className="min-w-0 flex-1 truncate text-right text-[15px] font-medium" style={{ color: theme.mutedTextColor }}>
                {card.translation}
              </span>
              {trailing?.(id)}
            </li>
          );
        })}
      </ul>
    </section>
  );

const RoundSummary = ({
  session,
  cardsById,
  theme,
  onNext,
}: {
  session: MemorizeState;
  cardsById: Map<string, Flashcard>;
  theme: SetTheme;
  onNext: () => void;
}) => {
  const { t } = useTranslation();
  const still = stillLearningThisRound(session);
  return (
    <Panel theme={theme}>
      <h2 className="text-[26px] font-bold lg:text-[32px]" style={{ color: theme.titleColor }}>
        {t('memorize.round.title', { round: session.round })}
      </h2>
      <p className="text-[15px] font-semibold" style={{ color: theme.mutedTextColor }}>
        {t('memorize.round.body', { learned: learnedCount(session), total: session.order.length })}
      </p>
      <WordList title={t('memorize.round.learned')} ids={session.learnedThisRound} cardsById={cardsById} theme={theme} />
      <WordList title={t('memorize.round.stillLearning')} ids={still} cardsById={cardsById} theme={theme} />
      <PrimaryButton theme={theme} onClick={onNext} autoFocus>
        {t('memorize.round.next')}
      </PrimaryButton>
    </Panel>
  );
};

const FinishView = ({
  session,
  cardsById,
  theme,
  onPracticeHard,
  onStartOver,
  onExit,
}: {
  session: MemorizeState;
  cardsById: Map<string, Flashcard>;
  theme: SetTheme;
  onPracticeHard: () => void;
  onStartOver: () => void;
  onExit: () => void;
}) => {
  const { t } = useTranslation();
  const hard = hardCardIds(session);
  return (
    <Panel theme={theme}>
      <span className="relative grid size-[96px] place-items-center">
        <span aria-hidden className="absolute inset-0 rounded-full" style={{ background: fade(theme.softAccent, 60) }} />
        <Confetti aria-hidden weight="fill" className="relative size-[40px] -rotate-12" style={{ color: theme.accent }} />
      </span>
      <h2 className="text-[28px] font-bold lg:text-[34px]" style={{ color: theme.titleColor }}>
        {t('memorize.finish.title')}
      </h2>
      <div className="flex flex-col items-center gap-1">
        <span className="text-[44px] leading-none font-bold tabular-nums" style={{ color: theme.accent }}>
          {accuracy(session)}%
        </span>
        <span className="text-[14px] font-semibold" style={{ color: theme.mutedTextColor }}>
          {t('memorize.finish.correctOf', { correct: session.correctAnswers, total: session.answers })}
        </span>
      </div>
      <WordList
        title={t('memorize.finish.hardWords')}
        ids={hard}
        cardsById={cardsById}
        theme={theme}
        trailing={(id) => (
          <span
            className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums"
            style={{ background: 'var(--color-cs-red-preview)', color: 'var(--color-cs-red-title)' }}
          >
            {t('memorize.finish.mistakes', { count: session.cards[id]?.mistakes ?? 0 })}
          </span>
        )}
      />
      <div className="flex w-full flex-col gap-3">
        {hard.length > 0 && (
          <PrimaryButton theme={theme} onClick={onPracticeHard} autoFocus>
            {t('memorize.finish.practiceHard')}
          </PrimaryButton>
        )}
        <div className="flex w-full flex-col gap-3 sm:flex-row">
          <SecondaryButton theme={theme} onClick={onStartOver}>
            <ArrowClockwise size={18} weight="bold" aria-hidden />
            {t('memorize.resume.startOver')}
          </SecondaryButton>
          {hard.length > 0 ? (
            <SecondaryButton theme={theme} onClick={onExit}>
              {t('memorize.backToSet')}
            </SecondaryButton>
          ) : (
            <PrimaryButton theme={theme} onClick={onExit} autoFocus>
              {t('memorize.backToSet')}
            </PrimaryButton>
          )}
        </div>
      </div>
    </Panel>
  );
};

// MARK: - Building blocks

const Panel = ({ theme, children }: { theme: SetTheme; children: ReactNode }) => (
  <div
    className="mx-auto flex w-full max-w-[620px] flex-col items-center gap-5 rounded-[30px] px-5 py-8 text-center lg:px-8"
    style={{
      background: theme.sectionBackground,
      border: `1px solid ${fade('var(--color-surface)', 90)}`,
      boxShadow: `0 12px 24px ${theme.shadowColor}`,
    }}
  >
    {children}
  </div>
);

const PrimaryButton = ({
  theme,
  onClick,
  autoFocus,
  children,
}: {
  theme: SetTheme;
  onClick: () => void;
  autoFocus?: boolean;
  children: ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    autoFocus={autoFocus}
    className="flex h-[52px] w-full flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-[16px] font-bold text-white transition-transform hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none"
    style={{ background: theme.accent }}
  >
    {children}
  </button>
);

const SecondaryButton = ({
  theme,
  onClick,
  children,
}: {
  theme: SetTheme;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="flex h-[52px] w-full flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-[16px] font-bold transition-transform hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none"
    style={{ background: theme.fieldBackground, color: theme.titleColor }}
  >
    {children}
  </button>
);
