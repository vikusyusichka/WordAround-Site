/* Test — full-screen, in the set's colours like Memorize: the settings, then
   every question on one page (grouped by kind, answered in any order), then
   the mark and a review of each answer.

   Enter in a written answer moves on to the next question rather than
   handing the test in: only the button at the bottom does that.

   Started from homework, the test starts with at least the questions the
   teacher asked for, and the result says whether this attempt counted (QA:
   it said nothing, and one question of 20 counted). */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { useBlocker } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowClockwise,
  ArrowLeft,
  Check,
  CheckCircle,
  Exam,
  GearSix,
  Minus,
  Plus,
  SpeakerHigh,
  WarningCircle,
  X,
} from '@phosphor-icons/react';

import {
  SessionPanel,
  SessionPrimaryButton,
  SessionSecondaryButton,
  SettingsSection,
  SettingsToggle,
} from '@/components/memorize/SessionParts';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import type { SetTestRun } from '@/hooks/useSetTest';
import { countsFor, requiredQuestions, type Assignment } from '@/lib/assignments/model';
import { tint } from '@/lib/colorMix';
import type { FlashcardSet } from '@/lib/models';
import type { SetTheme } from '@/lib/setColors';
import {
  isAnswered,
  SET_TEST_TYPES,
  unansweredCount,
  type SetTestQuestion,
  type SetTestReviewItem,
} from '@/lib/setTestSession';

interface SetTestScreenProps {
  set: FlashcardSet;
  theme: SetTheme;
  test: SetTestRun;
  onExit: () => void;
  /** The homework this test was started from, and the way back to it. */
  homework?: { assignment: Assignment; onBack: () => void };
}

const questionId = (index: number) => `set-test-q-${index}`;

/** Bring a question into view and put the cursor in it. */
const focusQuestion = (index: number) => {
  const el = document.getElementById(questionId(index));
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.querySelector<HTMLElement>('input, button[data-answer]')?.focus({ preventScroll: true });
};

const formatDuration = (ms: number): string => {
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

export const SetTestScreen = ({ set, theme, test, onExit, homework }: SetTestScreenProps) => {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);

  /* The page behind must not scroll while this covers it. */
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  /* Each step starts at the top. */
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [test.phase]);

  /* Homework that leaves nothing to choose — the count is fixed and the set
     makes only one kind of question — starts at once: the settings screen
     in between was one more tap with nothing on it to decide (QA). Once per
     visit, so "Change settings" after the results still shows it. */
  const autoStarted = useRef(false);
  const nothingToChoose =
    !!homework && test.maxCount > 0 && test.minCount >= test.maxCount && test.allowedTypes.length <= 1;
  const { phase, start } = test;
  useEffect(() => {
    if (autoStarted.current || !nothingToChoose || phase !== 'setup') return;
    autoStarted.current = true;
    start();
  }, [nothingToChoose, phase, start]);

  const total = test.questions.length;
  const answered = total - unansweredCount(test.questions, test.answers);
  /* Leaving with answers given loses them, so it asks first — whichever way
     the learner leaves: the ✕ here, the sidebar, the browser's Back, a
     reload. Once handed in, nothing is lost and nothing asks. */
  const blocker = useBlocker({
    shouldBlockFn: () => test.phase === 'taking' && answered > 0,
    enableBeforeUnload: () => test.phase === 'taking' && answered > 0,
    withResolver: true,
  });

  return (
    <motion.div
      ref={scrollRef}
      /* A page, like Memorize: on desktop the sidebar stays uncovered and
         working. QA: covered by this layer, Home and Notes did nothing. */
      className="fixed inset-0 z-[70] flex flex-col overflow-y-auto lg:left-(--spacing-shell-sidebar)"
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
            aria-label={t('memorize.backToSet')}
            className="grid size-11 shrink-0 place-items-center rounded-full shadow-[0_5px_10px_rgba(0,0,0,0.06)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none lg:size-12"
            style={{ background: theme.fieldBackground, color: theme.titleColor }}
          >
            <X size={16} weight="bold" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 className="truncate text-[18px] font-bold lg:text-[22px]" style={{ color: theme.titleColor }}>
              {t('setTest.title')}
            </h1>
            <span className="truncate text-[13px] font-semibold" style={{ color: theme.mutedTextColor }}>
              {set.title}
            </span>
          </div>
        </div>

        {test.phase === 'taking' && (
          /* Stays in view while scrolling through the questions. */
          <div
            className="sticky top-[var(--app-bar-h,0px)] z-10 -mx-4 mt-3 flex items-center gap-3 px-4 py-2 sm:-mx-6 sm:px-6"
            style={{ background: theme.screenBackground }}
          >
            <span
              role="progressbar"
              aria-label={t('setTest.progressLabel')}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={answered}
              className="h-3 flex-1 overflow-hidden rounded-full"
              style={{ background: theme.softAccent }}
            >
              <span
                className="block h-full rounded-full transition-[width] duration-300"
                style={{ width: `${total ? Math.round((answered / total) * 100) : 0}%`, background: theme.accent }}
              />
            </span>
            <span className="shrink-0 text-[13px] font-bold tabular-nums" style={{ color: theme.mutedTextColor }}>
              {t('setTest.answered', { answered, total })}
            </span>
          </div>
        )}

        <div className="flex flex-1 flex-col justify-center py-6">
          {test.phase === 'setup' && <SetupView test={test} theme={theme} onExit={onExit} />}
          {test.phase === 'taking' && <TakingView test={test} theme={theme} />}
          {test.phase === 'results' && test.result && (
            <ResultsView test={test} theme={theme} onExit={onExit} setId={set.id} homework={homework} />
          )}
        </div>
      </div>

      {blocker.status === 'blocked' && (
        <ConfirmDialog
          title={t('setTest.leaveTitle')}
          body={t('setTest.leaveBody')}
          confirmLabel={t('setTest.leave')}
          layerClassName="z-[80]"
          onConfirm={blocker.proceed}
          onCancel={blocker.reset}
        />
      )}
    </motion.div>
  );
};

// MARK: - Settings

const SetupView = ({ test, theme, onExit }: { test: SetTestRun; theme: SetTheme; onExit: () => void }) => {
  const { t } = useTranslation();
  const { settings, maxCount, allowedTypes } = test;
  const [countText, setCountText] = useState(String(settings.count));

  if (maxCount === 0) {
    return (
      <SessionPanel theme={theme}>
        <h2 className="text-[24px] font-bold" style={{ color: theme.titleColor }}>
          {t('setTest.setup.noCardsTitle')}
        </h2>
        <p className="text-[15px] font-semibold" style={{ color: theme.mutedTextColor }}>
          {t('setTest.setup.noCards')}
        </p>
        <SessionPrimaryButton theme={theme} onClick={onExit} autoFocus>
          {t('memorize.backToSet')}
        </SessionPrimaryButton>
      </SessionPanel>
    );
  }

  const setCount = (count: number) => {
    const next = Math.min(Math.max(count, test.minCount), maxCount);
    setCountText(String(next));
    test.changeSettings({ ...settings, count: next });
  };

  const setType = (type: (typeof SET_TEST_TYPES)[number], on: boolean) =>
    test.changeSettings({
      ...settings,
      types: on ? [...settings.types, type] : settings.types.filter((x) => x !== type),
    });

  const pill = (active: boolean, label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="h-12 flex-1 rounded-2xl px-3 text-[15px] font-bold transition-colors focus-visible:outline-none"
      style={
        active
          ? { background: theme.accent, color: '#fff' }
          : { background: theme.fieldBackground, color: theme.mutedTextColor }
      }
    >
      {label}
    </button>
  );

  const stepButton = (label: string, disabled: boolean, onClick: () => void, icon: ReactNode) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid size-12 shrink-0 place-items-center rounded-2xl transition-opacity focus-visible:outline-none disabled:opacity-40"
      style={{ background: theme.fieldBackground, color: theme.titleColor }}
    >
      {icon}
    </button>
  );

  return (
    <SessionPanel theme={theme} align="start">
      <div className="flex items-center gap-3">
        <span
          className="grid size-12 shrink-0 place-items-center rounded-2xl"
          style={{ background: theme.softAccent, color: theme.accent }}
        >
          <Exam size={26} weight="fill" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 className="text-[22px] font-bold lg:text-[26px]" style={{ color: theme.titleColor }}>
            {t('setTest.setup.title')}
          </h2>
          <span className="text-[14px] font-semibold" style={{ color: theme.mutedTextColor }}>
            {t('setTest.setup.body')}
          </span>
        </div>
      </div>

      <SettingsSection title={t('setTest.setup.questions')} theme={theme}>
        <div className="flex items-center gap-2.5">
          {stepButton(t('setTest.setup.fewer'), settings.count <= test.minCount, () => setCount(settings.count - 1), (
            <Minus size={18} weight="bold" />
          ))}
          <input
            type="number"
            inputMode="numeric"
            min={test.minCount}
            max={maxCount}
            value={countText}
            aria-label={t('setTest.setup.questions')}
            onChange={(e) => {
              setCountText(e.target.value);
              const n = Number.parseInt(e.target.value, 10);
              if (Number.isFinite(n) && n >= 1) test.changeSettings({ ...settings, count: Math.min(n, maxCount) });
            }}
            onBlur={() => setCountText(String(settings.count))}
            className="h-12 w-20 rounded-2xl text-center text-[18px] font-bold tabular-nums outline-none"
            style={{ background: theme.fieldBackground, color: theme.titleColor }}
          />
          {stepButton(t('setTest.setup.more'), settings.count >= maxCount, () => setCount(settings.count + 1), (
            <Plus size={18} weight="bold" />
          ))}
          <span className="ml-1 text-[14px] font-semibold" style={{ color: theme.mutedTextColor }}>
            {t('setTest.setup.max', { max: maxCount })}
          </span>
        </div>
        {test.minCount > 1 && (
          <p className="mt-2 text-[13px] font-semibold" style={{ color: theme.mutedTextColor }}>
            {t('setTest.setup.homeworkMin', { count: test.minCount })}
          </p>
        )}
      </SettingsSection>

      <SettingsSection title={t('memorize.settings.answerWith')} theme={theme}>
        <div className="flex gap-2.5">
          {pill(settings.direction === 'wordToTranslation', t('memorize.settings.withTranslation'), () =>
            test.changeSettings({ ...settings, direction: 'wordToTranslation' }),
          )}
          {pill(settings.direction === 'translationToWord', t('memorize.settings.withWord'), () =>
            test.changeSettings({ ...settings, direction: 'translationToWord' }),
          )}
        </div>
      </SettingsSection>

      <SettingsSection title={t('setTest.setup.types')} theme={theme}>
        {SET_TEST_TYPES.map((type) => {
          const allowed = allowedTypes.includes(type);
          const on = settings.types.includes(type);
          return (
            <SettingsToggle
              key={type}
              label={t(`setTest.types.${type}`)}
              checked={on}
              /* Off when the set can't make it; the last one on stays on. */
              disabled={!allowed || (on && settings.types.length === 1)}
              hint={allowed ? undefined : t('setTest.setup.needsTwo')}
              theme={theme}
              onChange={(value) => setType(type, value)}
            />
          );
        })}
      </SettingsSection>

      <SessionPrimaryButton theme={theme} onClick={test.start} autoFocus>
        {t('setTest.setup.start')}
      </SessionPrimaryButton>
    </SessionPanel>
  );
};

// MARK: - Questions

const TakingView = ({ test, theme }: { test: SetTestRun; theme: SetTheme }) => {
  const { t } = useTranslation();
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const total = test.questions.length;
  const missing = unansweredCount(test.questions, test.answers);
  const firstMissing = test.questions.find((q) => !isAnswered(test.answers, q.index));

  const handIn = () => {
    if (missing > 0 && !confirmSubmit) setConfirmSubmit(true);
    else test.submit();
  };

  return (
    <div className="flex flex-col gap-8">
      {SET_TEST_TYPES.map((type) => {
        const group = test.questions.filter((q) => q.type === type);
        if (group.length === 0) return null;
        return (
          <section key={type} className="flex flex-col gap-4">
            <h2 className="text-[15px] font-bold tracking-wide uppercase" style={{ color: theme.mutedTextColor }}>
              {t(`setTest.types.${type}`)} · {group.length}
            </h2>
            {group.map((q) => (
              <QuestionCard
                key={`${q.index}-${q.cardId}`}
                question={q}
                total={total}
                given={test.answers[q.index]}
                direction={test.settings.direction}
                theme={theme}
                onAnswer={(value) => {
                  test.answer(q.index, value);
                  setConfirmSubmit(false);
                }}
                onSpeak={() => test.speakPrompt(q)}
                onNext={() => {
                  if (q.index + 1 < total) focusQuestion(q.index + 1);
                  else document.getElementById('set-test-submit')?.focus();
                }}
              />
            ))}
          </section>
        );
      })}

      <div className="flex flex-col gap-3">
        {confirmSubmit && missing > 0 && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-[22px] p-4"
            style={{ background: theme.sectionBackground, border: `1.5px solid ${tint(theme.accent, 35)}` }}
          >
            <span className="text-[15px] font-bold" style={{ color: theme.titleColor }}>
              {t('setTest.unanswered', { count: missing })}
            </span>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <SessionSecondaryButton
                theme={theme}
                onClick={() => {
                  setConfirmSubmit(false);
                  if (firstMissing) focusQuestion(firstMissing.index);
                }}
              >
                {t('setTest.goToUnanswered')}
              </SessionSecondaryButton>
              <SessionPrimaryButton theme={theme} onClick={test.submit}>
                {t('setTest.submitAnyway')}
              </SessionPrimaryButton>
            </div>
          </div>
        )}
        {!confirmSubmit && (
          <button
            id="set-test-submit"
            type="button"
            onClick={handIn}
            className="flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl text-[17px] font-bold text-white transition-transform hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none"
            style={{ background: theme.accent, boxShadow: `0 8px 16px ${theme.shadowColor}` }}
          >
            <Check size={20} weight="bold" aria-hidden />
            {t('setTest.submit')}
          </button>
        )}
      </div>
    </div>
  );
};

const QuestionCard = ({
  question: q,
  total,
  given,
  direction,
  theme,
  onAnswer,
  onSpeak,
  onNext,
}: {
  question: SetTestQuestion;
  total: number;
  given: string | undefined;
  direction: SetTestRun['settings']['direction'];
  theme: SetTheme;
  onAnswer: (value: string) => void;
  onSpeak: () => void;
  onNext: () => void;
}) => {
  const { t } = useTranslation();
  const answerSide = direction === 'wordToTranslation' ? 'translation' : 'word';
  const promptSide = answerSide === 'translation' ? 'word' : 'translation';

  return (
    <div
      id={questionId(q.index)}
      role="group"
      aria-label={t('setTest.questionLabel', { number: q.index + 1, total })}
      className="flex scroll-mt-20 flex-col gap-4 rounded-[26px] px-5 py-5 lg:px-6"
      style={{
        background: theme.sectionBackground,
        border: `1px solid ${tint('var(--color-surface)', 90)}`,
        boxShadow: `0 8px 18px ${theme.shadowColor}`,
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-bold tabular-nums" style={{ color: theme.mutedTextColor }}>
          {q.index + 1} / {total}
        </span>
        <button
          type="button"
          onClick={onSpeak}
          aria-label={t('study.speak')}
          className="grid size-10 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none"
          style={{ color: theme.accent }}
        >
          <SpeakerHigh size={20} weight="fill" />
        </button>
      </div>

      {q.type === 'trueFalse' ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Side label={t(`setTest.side.${promptSide}`)} text={q.prompt} theme={theme} />
            <Side label={t(`setTest.side.${answerSide}`)} text={q.pairedAnswer} theme={theme} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(['true', 'false'] as const).map((value) => (
              <OptionButton
                key={value}
                selected={given === value}
                theme={theme}
                onClick={() => onAnswer(value)}
              >
                {t(`setTest.${value}`)}
              </OptionButton>
            ))}
          </div>
        </>
      ) : (
        <>
          <span
            className="text-[26px] leading-tight font-bold break-words lg:text-[30px]"
            style={{ color: theme.titleColor }}
          >
            {q.prompt}
          </span>
          <span className="text-[13px] font-bold tracking-wide uppercase" style={{ color: theme.accent }}>
            {t(`memorize.instruction.${q.type}.${answerSide}`)}
          </span>
          {q.type === 'choice' ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {q.options.map((option, i) => (
                <OptionButton
                  key={`${i}-${option}`}
                  selected={given === option}
                  theme={theme}
                  number={i + 1}
                  onClick={() => onAnswer(option)}
                >
                  {option}
                </OptionButton>
              ))}
            </div>
          ) : (
            <input
              value={given ?? ''}
              onChange={(e) => onAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onNext();
                }
              }}
              aria-label={t('memorize.typeAnswer')}
              placeholder={t('memorize.typeAnswer')}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="h-[56px] w-full rounded-[18px] px-5 text-[17px] font-semibold outline-none"
              style={{
                background: theme.fieldBackground,
                border: `2px solid ${given?.trim() ? theme.accent : tint(theme.softBorderColor, 95)}`,
                color: theme.titleColor,
              }}
            />
          )}
        </>
      )}
    </div>
  );
};

const Side = ({ label, text, theme }: { label: string; text: string; theme: SetTheme }) => (
  <div className="flex flex-col gap-1 rounded-[18px] px-4 py-3" style={{ background: theme.fieldBackground }}>
    <span className="text-[12px] font-bold tracking-wide uppercase" style={{ color: theme.mutedTextColor }}>
      {label}
    </span>
    <span className="text-[22px] leading-tight font-bold break-words" style={{ color: theme.titleColor }}>
      {text}
    </span>
  </div>
);

const OptionButton = ({
  selected,
  number,
  theme,
  onClick,
  children,
}: {
  selected: boolean;
  number?: number;
  theme: SetTheme;
  onClick: () => void;
  children: ReactNode;
}) => {
  const style: CSSProperties = selected
    ? { background: theme.softAccent, border: `2px solid ${theme.accent}`, color: theme.titleColor }
    : { background: theme.fieldBackground, border: '2px solid transparent', color: theme.titleColor };
  return (
    <button
      type="button"
      data-answer
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-[54px] items-center gap-3 rounded-[18px] px-4 py-2.5 text-[16px] font-semibold transition-transform hover:-translate-y-0.5 focus-visible:outline-none lg:text-[17px] ${
        number === undefined ? 'justify-center' : 'text-left'
      }`}
      style={style}
    >
      {number !== undefined && (
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold"
          style={
            selected
              ? { background: theme.accent, color: '#fff' }
              : { background: theme.softAccent, color: theme.accent }
          }
        >
          {number}
        </span>
      )}
      <span className={number === undefined ? '' : 'min-w-0 flex-1 break-words'}>{children}</span>
    </button>
  );
};

// MARK: - Result

const verdictKey = (percent: number) =>
  percent >= 90 ? 'excellent' : percent >= 70 ? 'good' : percent >= 50 ? 'fair' : 'low';

const HomeworkVerdict = ({
  assignment,
  setId,
  percent,
  total,
  theme,
}: {
  assignment: Assignment;
  setId: string;
  percent: number;
  total: number;
  theme: SetTheme;
}) => {
  const { t } = useTranslation();
  const counted = countsFor(assignment, { kind: 'setTest', refId: setId, percent, total });
  const needed = requiredQuestions(assignment, setId);
  const reason = counted
    ? null
    : assignment.minPercent !== null && percent < assignment.minPercent
      ? t('setTest.homework.needsScore', { percent: assignment.minPercent })
      : t('setTest.homework.needsQuestions', { count: needed ?? total });
  const Icon = counted ? CheckCircle : WarningCircle;
  return (
    <p
      role="status"
      className={`flex w-full items-start gap-2.5 rounded-2xl px-4 py-3 text-left text-[15px] leading-snug font-semibold ${
        counted
          ? 'bg-[color-mix(in_srgb,var(--color-green-accent)_16%,transparent)] text-(--color-green-title)'
          : 'bg-[color-mix(in_srgb,var(--color-cs-yellow)_26%,transparent)]'
      }`}
      style={counted ? undefined : { color: theme.titleColor }}
    >
      <Icon size={20} weight="fill" aria-hidden className="mt-px shrink-0" />
      <span>
        <strong className="font-bold">
          {counted ? t('setTest.homework.counted') : t('setTest.homework.notCounted')}
        </strong>
        {reason && <span className="block font-medium">{reason}</span>}
      </span>
    </p>
  );
};

const ResultsView = ({
  test,
  theme,
  onExit,
  setId,
  homework,
}: {
  test: SetTestRun;
  theme: SetTheme;
  onExit: () => void;
  setId: string;
  homework?: SetTestScreenProps['homework'];
}) => {
  const { t } = useTranslation();
  const [onlyMistakes, setOnlyMistakes] = useState(false);
  const result = test.result;
  if (!result) return null;
  const mistakes = result.total - result.correct;
  const shown = onlyMistakes ? result.items.filter((i) => !i.correct) : result.items;

  return (
    <div className="flex flex-col gap-6">
      <SessionPanel theme={theme}>
        <h2 className="text-[26px] font-bold lg:text-[32px]" style={{ color: theme.titleColor }}>
          {t(`setTest.results.${verdictKey(result.percent)}`)}
        </h2>
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-[52px] leading-none font-bold tabular-nums" style={{ color: theme.accent }}>
            {result.percent}%
          </span>
          <span className="text-[15px] font-semibold" style={{ color: theme.titleColor }}>
            {t('setTest.results.correctOf', { correct: result.correct, total: result.total })}
          </span>
          <span className="text-[14px] font-semibold tabular-nums" style={{ color: theme.mutedTextColor }}>
            {t('setTest.results.time', { time: formatDuration(test.durationMs) })}
          </span>
        </div>
        {homework && (
          <HomeworkVerdict
            assignment={homework.assignment}
            setId={setId}
            percent={result.percent}
            total={result.total}
            theme={theme}
          />
        )}
        <div className="flex w-full flex-col gap-3">
          <SessionPrimaryButton theme={theme} onClick={test.retake} autoFocus>
            <ArrowClockwise size={18} weight="bold" aria-hidden />
            {t('setTest.results.retake')}
          </SessionPrimaryButton>
          <div className="flex w-full flex-col gap-3 sm:flex-row">
            <SessionSecondaryButton theme={theme} onClick={test.setup}>
              <GearSix size={18} weight="bold" aria-hidden />
              {t('setTest.results.changeSettings')}
            </SessionSecondaryButton>
            {homework ? (
              <SessionSecondaryButton theme={theme} onClick={homework.onBack}>
                <ArrowLeft size={18} weight="bold" aria-hidden />
                {t('setTest.homework.back')}
              </SessionSecondaryButton>
            ) : (
              <SessionSecondaryButton theme={theme} onClick={onExit}>
                {t('memorize.backToSet')}
              </SessionSecondaryButton>
            )}
          </div>
        </div>
      </SessionPanel>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[17px] font-bold" style={{ color: theme.titleColor }}>
            {t('setTest.results.review')}
          </h3>
          {mistakes > 0 && mistakes < result.total && (
            <div className="flex gap-2" role="group" aria-label={t('setTest.results.review')}>
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={onlyMistakes === value}
                  onClick={() => setOnlyMistakes(value)}
                  className="h-9 rounded-full px-4 text-[14px] font-bold focus-visible:outline-none"
                  style={
                    onlyMistakes === value
                      ? { background: theme.accent, color: '#fff' }
                      : { background: theme.fieldBackground, color: theme.mutedTextColor }
                  }
                >
                  {value
                    ? t('setTest.results.mistakes', { n: mistakes })
                    : t('setTest.results.all', { n: result.total })}
                </button>
              ))}
            </div>
          )}
        </div>
        <ul className="flex flex-col gap-3">
          {shown.map((item) => (
            <ReviewRow key={item.question.index} item={item} total={result.total} theme={theme} />
          ))}
        </ul>
      </section>
    </div>
  );
};

const ReviewRow = ({ item, total, theme }: { item: SetTestReviewItem; total: number; theme: SetTheme }) => {
  const { t } = useTranslation();
  const { question: q, given, correct } = item;
  const isTrueFalse = q.type === 'trueFalse';
  const shownGiven = !given.trim()
    ? t('setTest.results.noAnswer')
    : isTrueFalse
      ? t(`setTest.${given === 'true' ? 'true' : 'false'}`)
      : given;
  const rightAnswer = isTrueFalse ? t(`setTest.${q.pairIsTrue ? 'true' : 'false'}`) : q.expected;

  return (
    <li
      className="flex flex-col gap-2 rounded-[20px] px-4 py-3.5"
      style={{
        background: theme.sectionBackground,
        borderLeft: `5px solid ${correct ? 'var(--color-cs-green)' : 'var(--color-cs-red)'}`,
        boxShadow: `0 6px 12px ${theme.shadowColor}`,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 text-[17px] font-bold break-words" style={{ color: theme.titleColor }}>
          {isTrueFalse ? `${q.prompt} — ${q.pairedAnswer}` : q.prompt}
        </span>
        <span className="shrink-0 text-[12px] font-bold tabular-nums" style={{ color: theme.mutedTextColor }}>
          {q.index + 1} / {total}
        </span>
      </div>
      <span
        className="self-start rounded-xl px-2.5 py-1 text-[14px] font-semibold"
        style={
          correct
            ? { background: 'var(--color-cs-green-preview)', color: 'var(--color-cs-green-title)' }
            : { background: 'var(--color-cs-red-preview)', color: 'var(--color-cs-red-title)' }
        }
      >
        <span className="sr-only">{correct ? t('memorize.correct') : t('memorize.notQuite')} · </span>
        {t('setTest.results.yourAnswer')}: {shownGiven}
      </span>
      {!correct && (
        <span className="text-[14px] font-semibold" style={{ color: theme.titleColor }}>
          {t('setTest.results.correctAnswer')}: <strong>{rightAnswer}</strong>
        </span>
      )}
      {isTrueFalse && !q.pairIsTrue && (
        <span className="text-[13px] font-medium" style={{ color: theme.mutedTextColor }}>
          {q.prompt} → {q.expected}
        </span>
      )}
    </li>
  );
};
