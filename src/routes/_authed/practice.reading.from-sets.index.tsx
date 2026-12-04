/* Reading From Sets — /practice/reading/from-sets. Library of generated
   readings + the creation flow (pick a flashcard set → vocab preview →
   config → AI generate). Web port of ReadingFromSetCreationView +
   ReadingModeLibraryView. */
import { useEffect, useMemo, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Plus } from '@phosphor-icons/react';

import { MobileBackButton } from '@/components/shell/MobileBackButton';
import { ItemActionDialogs } from '@/components/shell/ItemActionDialogs';
import { PageHeader } from '@/components/shell/PageHeader';
import { SetupSection } from '@/components/practice/SetupSection';
import { OptionPillGroup } from '@/components/practice/OptionPill';
import { StartButton } from '@/components/practice/StartButton';
import { ReadingTextCard } from '@/components/reading/ReadingTextCard';
import { ReadingLanguagePicker } from '@/components/reading/ReadingLanguagePicker';
import { ReadingModePage } from '@/components/reading/ReadingModePage';
import { GrammarNotesEmptyState } from '@/components/grammar/GrammarNotesEmptyState';
import { SetSelectionModal } from '@/components/writing/SetSelectionModal';
import {
  useDeleteReadingItem,
  useReadingItemsQuery,
  useRenameReadingItem,
  useSaveReadingItem,
} from '@/hooks/useReadingItems';
import { useUid } from '@/hooks/useUid';
import { useReadingLanguage } from '@/hooks/useReadingLanguage';
import { saveModeLanguage } from '@/lib/readingLanguagePrefs';
import { allowAI, countAI } from '@/stores/premiumStore';
import { READING_ACCENT, READING_ACCENT_TEXT } from '@/lib/readingTheme';
import { detectTextLanguage } from '@/lib/textLanguageDetect';
import {
  extractVocabulary,
  FROM_SET_DIFFICULTIES,
  FROM_SET_LENGTHS,
  FROM_SET_MIN_WORDS,
  FromSetError,
  GENERATION_STYLES,
  generateFromSetItem,
  type FromSetLength,
  type ReadingFromSetVocabulary,
  type ReadingGenerationStyle,
} from '@/lib/readingFromSets';
import type { FlashcardSet, ReadingDifficulty, ReadingLibraryItem } from '@/lib/models';

export const Route = createFileRoute('/_authed/practice/reading/from-sets/')({
  component: FromSetsScreen,
});

// Colours come from READING_MODE_THEME.fromSets via ReadingModePage.
const ACCENT = READING_ACCENT;
const ACCENT_DARK = READING_ACCENT_TEXT;

/** The language a set's terms are written in. Sets carry no language
    field (iOS has none either), so it is read from the words themselves. */
const detectSetLanguage = (set: FlashcardSet): string | null =>
  detectTextLanguage(set.cards.map((c) => c.word).join(' \n '));

function FromSetsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const uid = useUid();
  const { data: items, isLoading, isError } = useReadingItemsQuery('reading-from-sets');
  const saveItem = useSaveReadingItem();
  const renameItem = useRenameReadingItem();
  const deleteItem = useDeleteReadingItem();
  const [renameTarget, setRenameTarget] = useState<ReadingLibraryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ReadingLibraryItem | null>(null);
  const closeDialogs = () => {
    setRenameTarget(null);
    setDeleteTarget(null);
  };

  const [setPickerOpen, setSetPickerOpen] = useState(false);
  const [selectedSet, setSelectedSet] = useState<FlashcardSet | null>(null);
  const [difficulty, setDifficulty] = useState<ReadingDifficulty>('B1');
  const [length, setLength] = useState<FromSetLength>('medium');
  const [mode, setMode] = useState<ReadingGenerationStyle>('natural');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const language = useReadingLanguage('fromSets', uid);
  const setLanguageId = useMemo(
    () => (selectedSet ? detectSetLanguage(selectedSet) : null),
    [selectedSet],
  );
  /* A new set brings its own language, unless the learner picked one by hand. */
  const { suggest } = language;
  useEffect(() => {
    if (setLanguageId) suggest(setLanguageId);
  }, [setLanguageId, suggest]);

  const vocabulary: ReadingFromSetVocabulary | null = useMemo(() => {
    if (!selectedSet) return null;
    try {
      return extractVocabulary(selectedSet);
    } catch (e) {
      if (e instanceof FromSetError) return null;
      return null;
    }
  }, [selectedSet]);

  const tooFewWords = selectedSet !== null && vocabulary === null;

  const handleGenerate = async () => {
    if (!vocabulary || isGenerating) return;
    if (!allowAI('ai')) return;
    setIsGenerating(true);
    setError(null);
    try {
      const item = await generateFromSetItem(
        {
          vocabulary,
          targetLanguageId: language.languageId,
          difficulty,
          length,
          generationMode: mode,
          readingFocus: 'mainIdea',
        },
        uid as string,
      );
      countAI('ai');
      void saveModeLanguage(uid, 'fromSets', language.languageId).catch(() => {});
      saveItem.mutate(item, {
        onSuccess: () =>
          void navigate({
            to: '/practice/reading/session/$itemId',
            params: { itemId: item.id },
          }),
      });
    } catch {
      setError(t('reading.fromSets.generateError'));
    } finally {
      setIsGenerating(false);
    }
  };

  const openItem = (item: ReadingLibraryItem) =>
    void navigate({ to: '/practice/reading/session/$itemId', params: { itemId: item.id } });

  return (
    <ReadingModePage mode="fromSets" className="max-w-(--size-setup-max)">
      <PageHeader
        title={t('reading.fromSets.title')}
        subtitle={t('reading.fromSets.subtitle')}
        actions={
          <button
            type="button"
            onClick={() => setSetPickerOpen(true)}
            className="flex h-11 items-center gap-2 rounded-2xl bg-(--color-primary-blue-solid) px-4 text-[15px] font-semibold text-white shadow-[0_8px_14px_color-mix(in_srgb,var(--color-primary-blue-solid)_22%,transparent)] transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:outline-none"
          >
            <Plus size={18} weight="bold" />
            {t('reading.fromSets.pickSet')}
          </button>
        }
      />

      <div className="flex max-w-(--size-setup-max) flex-col gap-6">
        <MobileBackButton label={t('nav.reading')} onClick={() => void navigate({ to: '/practice/reading' })} />

        {/* Creation card (after a set is picked) */}
        {selectedSet && (
          <section className="flex flex-col gap-4 rounded-3xl border border-(--color-surface) bg-(--color-surface)/95 p-5 shadow-[0_4px_10px_rgba(0,0,0,0.045)]">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[16px] font-bold text-(--color-primary-blue-dark)">
                {selectedSet.title}
              </h2>
              <button
                type="button"
                onClick={() => setSetPickerOpen(true)}
                className="text-[13px] font-semibold text-(--color-primary-blue) hover:underline"
              >
                {t('reading.fromSets.changeSet')}
              </button>
            </div>

            {tooFewWords ? (
              <p role="alert" className="text-[14px] font-semibold text-(--color-cs-red)">
                {t('reading.fromSets.tooFewWords', { count: FROM_SET_MIN_WORDS })}
              </p>
            ) : (
              vocabulary && (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {vocabulary.words.slice(0, 14).map((w) => (
                      <span
                        key={w.term}
                        className="rounded-full bg-(--reading-accent-soft) px-2.5 py-1 text-[12px] font-bold text-(--reading-accent-text)"
                      >
                        {w.term}
                      </span>
                    ))}
                    {vocabulary.words.length > 14 && (
                      <span className="rounded-full bg-(--color-goal-bg) px-2.5 py-1 text-[12px] font-bold text-(--color-text-secondary)">
                        +{vocabulary.words.length - 14}
                      </span>
                    )}
                  </div>

                  <SetupSection title={t('reading.addText.language')} accentDark={ACCENT_DARK}>
                    <ReadingLanguagePicker
                      value={language.languageId}
                      onChange={language.pick}
                      note={
                        !language.isManual && setLanguageId === language.languageId
                          ? t('reading.language.fromSet')
                          : undefined
                      }
                    />
                  </SetupSection>

                  <SetupSection title={t('reading.fromSets.mode')} accentDark={ACCENT_DARK}>
                    <OptionPillGroup
                      options={GENERATION_STYLES.map((style) => ({ id: style, label: t(`reading.fromSets.modeOption.${style}`) }))}
                      value={mode}
                      onChange={setMode}
                      accent={ACCENT}
                      accentDark={ACCENT_DARK}
                      columns={2}
                    />
                  </SetupSection>

                  <SetupSection title={t('reading.addText.difficulty')} accentDark={ACCENT_DARK}>
                    <OptionPillGroup
                      options={FROM_SET_DIFFICULTIES.map((level) => ({ id: level, label: level }))}
                      value={difficulty}
                      onChange={setDifficulty}
                      accent={ACCENT}
                      accentDark={ACCENT_DARK}
                    />
                  </SetupSection>

                  <SetupSection title={t('reading.fromSets.length')} accentDark={ACCENT_DARK}>
                    <OptionPillGroup
                      options={FROM_SET_LENGTHS.map((l) => ({ id: l, label: t(`reading.addText.length.${l}`) }))}
                      value={length}
                      onChange={setLength}
                      accent={ACCENT}
                      accentDark={ACCENT_DARK}
                      columns={3}
                    />
                  </SetupSection>

                  {error && (
                    <p role="alert" className="text-[14px] font-semibold text-(--color-cs-red)">
                      {error}
                    </p>
                  )}

                  <StartButton
                    label={isGenerating || saveItem.isPending ? t('reading.fromSets.generating') : t('reading.fromSets.generate')}
                    icon="sparkles"
                    accent={ACCENT}
                    accentDark={ACCENT_DARK}
                    disabled={isGenerating || saveItem.isPending}
                    allowance="ai"
                    onClick={() => void handleGenerate()}
                  />
                </>
              )
            )}
          </section>
        )}

        {isLoading && (
          <p className="py-10 text-center text-[15px] font-medium text-(--color-text-secondary)">
            {t('reading.loading')}
          </p>
        )}
        {isError && (
          <p role="alert" className="py-10 text-center text-[15px] font-medium text-(--color-cs-red)">
            {t('reading.loadError')}
          </p>
        )}

        {items && items.length === 0 && !selectedSet && (
          <GrammarNotesEmptyState
            title={t('reading.fromSets.emptyTitle')}
            body={t('reading.fromSets.emptyBody')}
          />
        )}

        {items && items.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-[16px] font-bold text-(--color-primary-blue-dark)">
              {t('reading.fromSets.savedTitle')}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {items.map((item) => (
                <ReadingTextCard
                  key={item.id}
                  item={item}
                  onOpen={() => openItem(item)}
                  onRename={() => setRenameTarget(item)}
                  onDelete={() => setDeleteTarget(item)}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      <ItemActionDialogs
        renameTarget={renameTarget}
        deleteTarget={deleteTarget}
        deleteTitleKey="reading.card.deleteTitle"
        deleteBodyKey="reading.card.deleteConfirm"
        isDeleting={deleteItem.isPending}
        onRename={(title) => {
          if (renameTarget) renameItem.mutate({ id: renameTarget.id, title });
          closeDialogs();
        }}
        onDelete={() => {
          if (deleteTarget) deleteItem.mutate(deleteTarget.id);
          closeDialogs();
        }}
        onCancel={closeDialogs}
      />

      <SetSelectionModal
        open={setPickerOpen}
        onClose={() => setSetPickerOpen(false)}
        onSelect={(set) => {
          setSelectedSet(set);
          setSetPickerOpen(false);
          setError(null);
        }}
      />
    </ReadingModePage>
  );
}
