/* Story Mode setup — /practice/reading/story. Pick type / length /
   difficulty → generate the opening chapter → save → session. Saved stories
   list below (Continue). Web port of the StoryMode setup flow. */
import { useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { ItemActionDialogs } from '@/components/shell/ItemActionDialogs';
import { PageHeader } from '@/components/shell/PageHeader';
import { SetupSection } from '@/components/practice/SetupSection';
import { OptionPillGroup } from '@/components/practice/OptionPill';
import { StartButton } from '@/components/practice/StartButton';
import { ReadingTextCard } from '@/components/reading/ReadingTextCard';
import { ReadingLanguagePicker } from '@/components/reading/ReadingLanguagePicker';
import { ReadingModePage } from '@/components/reading/ReadingModePage';
import { GrammarNotesEmptyState } from '@/components/grammar/GrammarNotesEmptyState';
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
import {
  generateChapter,
  STORY_DIFFICULTIES,
  STORY_LENGTHS,
  STORY_TYPES,
  storyItemFromSession,
  type StoryConfiguration,
  type StoryLength,
  type StoryType,
} from '@/lib/storyMode';
import type { ReadingDifficulty, ReadingLibraryItem } from '@/lib/models';

export const Route = createFileRoute('/_authed/practice/reading/story/')({
  component: StorySetupScreen,
});

function StorySetupScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const uid = useUid();
  const { data: items, isLoading, isError } = useReadingItemsQuery('story-mode');
  const saveItem = useSaveReadingItem();
  const renameItem = useRenameReadingItem();
  const deleteItem = useDeleteReadingItem();
  const [renameTarget, setRenameTarget] = useState<ReadingLibraryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ReadingLibraryItem | null>(null);
  const closeDialogs = () => {
    setRenameTarget(null);
    setDeleteTarget(null);
  };

  const [storyType, setStoryType] = useState<StoryType>('adventure');
  const [storyLength, setStoryLength] = useState<StoryLength>('shortStory');
  const [difficulty, setDifficulty] = useState<ReadingDifficulty>('B1');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const language = useReadingLanguage('story', uid);

  const startStory = async () => {
    if (isGenerating || !uid) return;
    /* Only a NEW story counts; chapters of one already started stay free. */
    if (!allowAI('story')) return;
    setIsGenerating(true);
    setError(null);
    try {
      const config: StoryConfiguration = {
        languageId: language.languageId,
        storyType,
        storyLength,
        difficulty,
      };
      const chapter = await generateChapter(config, [], null);
      countAI('story');
      const item = storyItemFromSession({ ownerUID: uid, config, chapters: [chapter] });
      void saveModeLanguage(uid, 'story', config.languageId).catch(() => {});
      saveItem.mutate(item, {
        onSuccess: () =>
          void navigate({ to: '/practice/reading/story/$itemId', params: { itemId: item.id } }),
      });
    } catch {
      setError(t('reading.story.generateError'));
    } finally {
      setIsGenerating(false);
    }
  };

  const openItem = (item: ReadingLibraryItem) =>
    void navigate({ to: '/practice/reading/story/$itemId', params: { itemId: item.id } });

  return (
    <ReadingModePage mode="story" className="max-w-(--size-setup-max)">
      <PageHeader title={t('reading.story.title')} subtitle={t('reading.story.subtitle')} />

      <div className="flex w-full max-w-(--size-setup-max) flex-col gap-6">
        <SetupSection title={t('reading.addText.language')}>
          <ReadingLanguagePicker value={language.languageId} onChange={language.pick} />
        </SetupSection>

        <SetupSection title={t('reading.story.typeSection')}>
          <OptionPillGroup
            options={STORY_TYPES.map((type) => ({ id: type, label: t(`reading.story.type.${type}`) }))}
            value={storyType}
            onChange={setStoryType}
            columns={3}
          />
        </SetupSection>

        <SetupSection title={t('reading.story.lengthSection')}>
          <OptionPillGroup
            options={STORY_LENGTHS.map((length) => ({ id: length, label: t(`reading.story.length.${length}`) }))}
            value={storyLength}
            onChange={setStoryLength}
            columns={3}
          />
        </SetupSection>

        <SetupSection title={t('reading.addText.difficulty')}>
          <OptionPillGroup
            options={STORY_DIFFICULTIES.map((level) => ({ id: level, label: level }))}
            value={difficulty}
            onChange={setDifficulty}
          />
        </SetupSection>

        {error && (
          <p role="alert" className="text-[14px] font-semibold text-(--color-cs-red)">
            {error}
          </p>
        )}

        <StartButton
          label={isGenerating || saveItem.isPending ? t('reading.story.generating') : t('reading.story.start')}
          icon="book.fill"
          disabled={isGenerating || saveItem.isPending}
          allowance="story"
          onClick={() => void startStory()}
        />

        {isLoading && (
          <p className="py-6 text-center text-[15px] font-medium text-(--color-text-secondary)">
            {t('reading.loading')}
          </p>
        )}
        {isError && (
          <p role="alert" className="py-6 text-center text-[15px] font-medium text-(--color-cs-red)">
            {t('reading.loadError')}
          </p>
        )}

        {items && items.length === 0 && (
          <GrammarNotesEmptyState
            title={t('reading.story.emptyTitle')}
            body={t('reading.story.emptyBody')}
          />
        )}

        {items && items.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-[16px] font-bold text-(--color-primary-blue-dark)">
              {t('reading.story.savedTitle')}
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
    </ReadingModePage>
  );
}
