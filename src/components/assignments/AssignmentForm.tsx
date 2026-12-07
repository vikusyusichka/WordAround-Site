/* Giving a class some work: one of the teacher's sets, folders or own tests,
   how to practise it and how many times, an optional minimum score (and, for
   a set test, how many questions at least), a due day and a word for the
   students.

   Students have to be able to open what they're given, so something private
   is shared by link when it's assigned — never listed on Discover — and the
   form says so before the teacher presses Assign. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info, MagnifyingGlass, Minus, Plus } from '@phosphor-icons/react';

import { TYPE_ICONS, modeLabel } from '@/components/assignments/assignmentText';
import { OptionPillGroup } from '@/components/practice/OptionPill';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { DatePicker } from '@/components/shell/DatePicker';
import { useCreateAssignment, type AssignTarget } from '@/hooks/useAssignments';
import { useMyTests } from '@/hooks/useCustomTests';
import { useFoldersQuery } from '@/hooks/useFolders';
import { useMySharedFolders } from '@/hooks/useSharedFolders';
import { useMySharedSets } from '@/hooks/useSharedSets';
import { useSetsQuery } from '@/hooks/useSets';
import {
  ASSIGNMENT_MODES,
  ASSIGNMENT_NOTE_MAX,
  ALL_QUESTIONS,
  ASSIGNMENT_TYPES,
  MAX_ASSIGNMENT_COUNT,
  MIN_PERCENT_CHOICES,
  MIN_QUESTION_CHOICES,
  endOfDay,
  type AssignmentMode,
  type AssignmentType,
} from '@/lib/assignments/model';
import { addDays, parseIso, todayIso } from '@/lib/calendar';
import { testVisibility } from '@/lib/customTests/model';
import { testableCards } from '@/lib/setTestSession';
import { normalizeSearchText } from '@/lib/sharing';

interface PickerItem {
  id: string;
  title: string;
  detail: string;
  /** Known to be private (so assigning it will share it); false if unknown. */
  isPrivate: boolean;
}

const sectionTitle = 'text-[15px] font-bold text-(--color-primary-blue-dark)';

export const AssignmentForm = ({
  classId,
  onDone,
  onCancel,
}: {
  classId: string;
  onDone: () => void;
  onCancel: () => void;
}) => {
  const { t } = useTranslation();
  const sets = useSetsQuery();
  const folders = useFoldersQuery();
  const tests = useMyTests();
  const sharedSets = useMySharedSets();
  const sharedFolders = useMySharedFolders();
  const create = useCreateAssignment(classId);

  const [type, setType] = useState<AssignmentType>('set');
  const [targetId, setTargetId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<AssignmentMode>('any');
  const [count, setCount] = useState(3);
  const [minPercent, setMinPercent] = useState<number | null>(null);
  /* Every card unless the teacher asks for fewer: one question of 20 used to
     count as the whole test (QA). */
  const [minQuestions, setMinQuestions] = useState(ALL_QUESTIONS);
  const [due, setDue] = useState(() => addDays(todayIso(), 7));
  const [note, setNote] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const ownSets = (sets.data ?? []).filter((s) => !s.sharedFrom);
  const setsInFolder = (folderId: string) => ownSets.filter((s) => s.folderID === folderId);

  const lists: Record<AssignmentType, { items: PickerItem[]; isLoading: boolean; isError: boolean }> = {
    set: {
      items: ownSets.map((s) => ({
        id: s.id,
        title: s.title,
        detail: t('sets.cardCount', { count: s.cards.length }),
        isPrivate: !!sharedSets.data && !sharedSets.data.has(s.id),
      })),
      isLoading: sets.isLoading,
      isError: sets.isError,
    },
    folder: {
      items: (folders.data ?? []).map((f) => ({
        id: f.id,
        title: f.title,
        detail: t('sharedFolder.setCount', { count: setsInFolder(f.id).length }),
        isPrivate: !!sharedFolders.data && !sharedFolders.data.has(f.id),
      })),
      isLoading: folders.isLoading || sets.isLoading,
      isError: folders.isError || sets.isError,
    },
    customTest: {
      items: (tests.data ?? []).map((test) => ({
        id: test.id,
        title: test.title,
        detail: '',
        isPrivate: testVisibility(test) === 'private',
      })),
      isLoading: tests.isLoading,
      isError: tests.isError,
    },
  };
  const list = lists[type];
  const needle = normalizeSearchText(search.trim());
  const shown = needle ? list.items.filter((i) => normalizeSearchText(i.title).includes(needle)) : list.items;
  const chosen = list.items.find((i) => i.id === targetId) ?? null;
  const asksForScore = type === 'customTest' || mode === 'setTest';
  const asksForQuestions = type !== 'customTest' && mode === 'setTest';
  /* A set of 8 cards can't be asked for 10 or 20 questions: only All. */
  const chosenSet = type === 'set' ? ownSets.find((s) => s.id === targetId) : undefined;
  const setCards = chosenSet ? testableCards(chosenSet.cards).length : null;
  const questionChoices = MIN_QUESTION_CHOICES.filter(
    (n) => n === ALL_QUESTIONS || setCards === null || n < setCards,
  );

  const chooseType = (next: AssignmentType) => {
    setType(next);
    setTargetId(null);
    setSearch('');
    setMinPercent(null);
    setCount(next === 'customTest' ? 1 : 3);
    setErrorKey(null);
  };

  const target = (): AssignTarget | null => {
    if (!targetId) return null;
    if (type === 'set') {
      const set = ownSets.find((s) => s.id === targetId);
      return set ? { type, set } : null;
    }
    if (type === 'folder') {
      const folder = folders.data?.find((f) => f.id === targetId);
      return folder ? { type, folder, sets: setsInFolder(folder.id) } : null;
    }
    const test = tests.data?.find((x) => x.id === targetId);
    return test ? { type, test } : null;
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const picked = target();
    if (!picked) return setErrorKey(`assignments.form.pick.${type}`);
    if (picked.type === 'folder' && picked.sets.length === 0) return setErrorKey('assignments.form.emptyFolder');
    if (!parseIso(due) || due < todayIso()) return setErrorKey('assignments.form.dueInPast');
    setErrorKey(null);
    create.mutate(
      {
        target: picked,
        mode: type === 'customTest' ? 'any' : mode,
        count,
        minPercent: asksForScore ? minPercent : null,
        minQuestions: asksForQuestions ? (questionChoices.includes(minQuestions) ? minQuestions : ALL_QUESTIONS) : null,
        dueAt: endOfDay(due),
        note,
      },
      { onSuccess: onDone },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-6">
      <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
        <div className="flex flex-col gap-4">
          <h2 className={sectionTitle}>{t('assignments.form.what')}</h2>
          <OptionPillGroup<AssignmentType>
            options={ASSIGNMENT_TYPES.map((id) => ({ id, label: t(`assignments.type.${id}`) }))}
            value={type}
            onChange={chooseType}
          />

          <label className="relative block">
            <span className="sr-only">{t('assignments.form.search')}</span>
            <MagnifyingGlass
              size={18}
              weight="bold"
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-(--color-text-secondary)"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('assignments.form.search')}
              className="h-12 w-full rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) pr-4 pl-11 text-[15px] font-semibold text-(--color-primary-blue-dark) outline-none placeholder:font-medium placeholder:text-(--color-text-secondary) focus-visible:border-(--color-home-brand)"
            />
          </label>

          {list.isLoading ? (
            <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
              {t('classes.loading')}
            </p>
          ) : list.isError ? (
            <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
              {t('assignments.form.listError')}
            </p>
          ) : list.items.length === 0 ? (
            <p className="text-[15px] font-medium text-(--color-text-secondary)">{t(`assignments.form.none.${type}`)}</p>
          ) : (
            <ItemPicker
              type={type}
              items={shown}
              value={targetId}
              onChange={(id) => {
                setTargetId(id);
                setErrorKey(null);
              }}
              label={t(`assignments.form.pick.${type}`)}
            />
          )}

          {chosen?.isPrivate && (
            <p className="flex items-start gap-2 rounded-2xl bg-(--color-home-nav-sel-bg) px-4 py-3 text-[14px] leading-snug font-medium text-(--color-primary-blue-dark)">
              <Info size={18} weight="bold" aria-hidden className="mt-0.5 shrink-0" />
              {t(`assignments.form.willShare.${type}`)}
            </p>
          )}
        </div>
      </SurfaceCard>

      <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
        <div className="flex flex-col gap-5">
          {type !== 'customTest' && (
            <div className="flex flex-col gap-3">
              <h2 className={sectionTitle}>{t('assignments.form.how')}</h2>
              <OptionPillGroup<AssignmentMode>
                options={ASSIGNMENT_MODES.map((id) => ({ id, label: modeLabel(id, t) }))}
                value={mode}
                onChange={(next) => {
                  setMode(next);
                  if (next !== 'setTest') setMinPercent(null);
                }}
              />
            </div>
          )}

          <div className="flex flex-col gap-3">
            <h2 id="assign-count" className={sectionTitle}>
              {t(type === 'folder' ? 'assignments.form.countEach' : 'assignments.form.count')}
            </h2>
            <div role="group" aria-labelledby="assign-count" className="flex items-center gap-3">
              <StepButton
                label={t('assignments.form.fewer')}
                disabled={count <= 1}
                onClick={() => setCount((n) => Math.max(1, n - 1))}
              >
                <Minus size={18} weight="bold" aria-hidden />
              </StepButton>
              <output aria-live="polite" className="min-w-10 text-center text-[24px] font-bold text-(--color-primary-blue-dark) tabular-nums">
                {count}
              </output>
              <StepButton
                label={t('assignments.form.more')}
                disabled={count >= MAX_ASSIGNMENT_COUNT}
                onClick={() => setCount((n) => Math.min(MAX_ASSIGNMENT_COUNT, n + 1))}
              >
                <Plus size={18} weight="bold" aria-hidden />
              </StepButton>
            </div>
          </div>

          {asksForScore && (
            <div className="flex flex-col gap-3">
              <h2 className={sectionTitle}>{t('assignments.form.minScore')}</h2>
              <OptionPillGroup<string>
                options={[
                  { id: 'none', label: t('assignments.form.anyScore') },
                  ...MIN_PERCENT_CHOICES.map((p) => ({ id: String(p), label: `${p}%` })),
                ]}
                value={minPercent === null ? 'none' : String(minPercent)}
                onChange={(id) => setMinPercent(id === 'none' ? null : Number(id))}
              />
            </div>
          )}

          {asksForQuestions && (
            <div className="flex flex-col gap-3">
              <h2 className={sectionTitle}>{t('assignments.form.minQuestions')}</h2>
              <OptionPillGroup<string>
                options={questionChoices.map((n) => ({
                  id: String(n),
                  label:
                    n === ALL_QUESTIONS
                      ? setCards !== null
                        ? t('assignments.form.allCardsOf', { n: setCards })
                        : t('assignments.form.allCards')
                      : String(n),
                }))}
                value={String(questionChoices.includes(minQuestions) ? minQuestions : ALL_QUESTIONS)}
                onChange={(id) => setMinQuestions(Number(id))}
              />
              <p className="text-[13px] leading-snug font-medium text-(--color-text-secondary)">
                {t('assignments.form.minQuestionsHint')}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <h2 className={sectionTitle}>{t('assignments.form.due')}</h2>
            <div className="max-w-[280px]">
              <DatePicker value={due} onChange={setDue} label={t('assignments.form.due')} min={todayIso()} />
            </div>
          </div>

          <label className="flex flex-col gap-2">
            <span className={sectionTitle}>{t('assignments.form.note')}</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={ASSIGNMENT_NOTE_MAX}
              rows={3}
              placeholder={t('assignments.form.notePlaceholder')}
              className="rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 py-3 text-[15px] font-medium text-(--color-primary-blue-dark) outline-none placeholder:text-(--color-text-secondary) focus-visible:border-(--color-home-brand)"
            />
          </label>
        </div>
      </SurfaceCard>

      {(errorKey || create.isError) && (
        <p role="alert" className="text-[14px] font-medium text-(--color-cs-red)">
          {t(errorKey ?? 'assignments.form.saveError')}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={create.isPending}
          className="h-12 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          disabled={create.isPending}
          className="h-12 rounded-2xl bg-(--color-primary-blue-solid) px-6 text-[15px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {create.isPending ? t('assignments.form.assigning') : t('assignments.form.assign')}
        </button>
      </div>
    </form>
  );
};

const StepButton = ({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className="grid size-11 place-items-center rounded-full border border-(--color-auth-field-border) bg-(--color-surface) text-(--color-primary-blue) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
  >
    {children}
  </button>
);

/* A scrolling list of radio rows: a teacher may have hundreds of sets, and a
   <select> can neither show a set's size nor be searched as it's typed. */
const ItemPicker = ({
  type,
  items,
  value,
  onChange,
  label,
}: {
  type: AssignmentType;
  items: PickerItem[];
  value: string | null;
  onChange: (id: string) => void;
  label: string;
}) => {
  const { t } = useTranslation();
  const Icon = TYPE_ICONS[type];
  if (items.length === 0) {
    return <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('assignments.form.noMatch')}</p>;
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex max-h-[320px] flex-col gap-1.5 overflow-y-auto rounded-2xl border border-(--color-auth-field-border) p-1.5"
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(item.id)}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none ${
              selected ? 'bg-(--color-home-nav-sel-bg)' : 'hover:bg-(--color-hover-wash)'
            }`}
          >
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                selected ? 'bg-(--color-primary-blue-solid) text-white' : 'bg-(--color-hover-wash) text-(--color-text-secondary)'
              }`}
            >
              <Icon size={18} weight="bold" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] font-bold text-(--color-primary-blue-dark)">
                {item.title || t('assignments.untitled')}
              </span>
              {(item.detail || item.isPrivate) && (
                <span className="truncate text-[13px] font-medium text-(--color-text-secondary)">
                  {[item.detail, item.isPrivate ? t('assignments.form.private') : ''].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
};
