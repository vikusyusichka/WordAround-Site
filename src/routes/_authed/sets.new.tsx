import { useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { DownloadSimple } from '@phosphor-icons/react';

import { ContentContainer } from '@/components/shell/ContentContainer';
import { LeaveGuardDialog } from '@/components/shell/LeaveGuardDialog';
import { PageHeader } from '@/components/shell/PageHeader';
import { Icon } from '@/components/primitives/Icon';
import { CardEditor } from '@/components/create/CardEditor';
import { CreateSection } from '@/components/create/CreateSection';
import { ImportCardsScreen } from '@/components/create/ImportCardsScreen';
import { SetInfoFields } from '@/components/create/SetInfoFields';
import { SetPreviewCard } from '@/components/create/SetPreviewCard';
import { ThemedScreen } from '@/components/create/ThemedScreen';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useCreateSet } from '@/hooks/useSets';
import { themeForColor } from '@/lib/setColors';
import type { ParsedCard } from '@/lib/importCards';
import {
  emptyCard,
  emptyDraft,
  isBlankCard,
  isIncompleteCard,
  validateCreateSet,
  type CreateSetDraft,
} from '@/lib/createSetValidation';

export const Route = createFileRoute('/_authed/sets/new')({
  component: NewSetPage,
});

function NewSetPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const createSet = useCreateSet();
  const [draft, setDraft] = useState<CreateSetDraft>(emptyDraft);
  const [validationKey, setValidationKey] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  /* Set once a save is refused over unfinished cards; from then on the editor
     marks them as they are, so the marks go away as each one is filled in. */
  const [showIncomplete, setShowIncomplete] = useState(false);

  const theme = themeForColor(draft.colorId);
  const patch = (p: Partial<CreateSetDraft>) => setDraft((d) => ({ ...d, ...p }));

  /* Anything typed (title, description, any card field or picture) is worth
     a "leave without saving?" — picking a colour or icon alone is not. */
  const isDirty =
    draft.title.trim() !== '' ||
    draft.description.trim() !== '' ||
    draft.cards.some(
      (c) => c.word.trim() || c.translation.trim() || c.example.trim() || c.imageFile || c.imageURL,
    );
  const guard = useLeaveGuard(isDirty);

  const validCardCount = draft.cards.filter(
    (c) => c.word.trim() && c.translation.trim(),
  ).length;

  /* Imported cards are appended, so anything already typed in the editor
     survives the round trip; only the untouched blank rows are dropped. */
  const handleImport = (imported: ParsedCard[]) => {
    const kept = draft.cards.filter((c) => !isBlankCard(c));
    const added = imported.map((c) => ({
      ...emptyCard(),
      word: c.term,
      translation: c.definition,
    }));
    patch({ cards: [...kept, ...added] });
    setIsImporting(false);
  };

  const handleSave = () => {
    const { errorKey } = validateCreateSet(draft);
    if (errorKey) {
      setValidationKey(errorKey);
      if (errorKey === 'createSet.error.incompleteCards') {
        setShowIncomplete(true);
        /* Take the learner to the first card that needs them — it may be far
           up the list, after an import. */
        requestAnimationFrame(() => {
          const first = document.querySelector<HTMLElement>('[data-incomplete] [aria-invalid="true"]');
          first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
          first?.focus({ preventScroll: true });
        });
      }
      return;
    }
    setValidationKey(null);
    createSet.mutate(draft, {
      onSuccess: (set) =>
        void guard.leave(() => navigate({ to: '/sets/$id', params: { id: set.id } })),
    });
  };

  const mutationErrorKey =
    createSet.error instanceof Error && createSet.error.message.startsWith('createSet.')
      ? createSet.error.message
      : 'createSet.saveError';
  /* The unfinished-cards message lasts only while there are unfinished cards. */
  const staleIncomplete =
    validationKey === 'createSet.error.incompleteCards' && !draft.cards.some(isIncompleteCard);
  const shownError =
    (staleIncomplete ? null : validationKey) ?? (createSet.isError ? mutationErrorKey : null);

  if (isImporting) {
    return (
      <>
        <ImportCardsScreen
          theme={theme}
          onCancel={() => setIsImporting(false)}
          onImport={handleImport}
        />
        <LeaveGuardDialog blocker={guard.blocker} />
      </>
    );
  }

  return (
    <ContentContainer>
      <ThemedScreen background={theme.screenBackground} />
      <PageHeader title={t('createSet.title')} subtitle={t('createSet.subtitle')} />

      <div className="flex flex-col gap-3.5 lg:gap-[18px]">
        <SetInfoFields values={draft} onChange={patch} theme={theme}>
          <CreateSection title={t('createSet.cardsSection')} theme={theme}>
            <button
              type="button"
              onClick={() => setIsImporting(true)}
              className="flex h-11 items-center gap-2 self-start rounded-2xl bg-(--color-surface) px-4 text-[15px] font-semibold transition-colors hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              style={{ color: theme.accent, boxShadow: `0 4px 10px ${theme.shadowColor}` }}
            >
              <DownloadSimple size={18} weight="bold" />
              {t('createSet.import.button')}
            </button>

            <CardEditor
              cards={draft.cards}
              onChange={(cards) => patch({ cards })}
              theme={theme}
              showIncomplete={showIncomplete}
            />
          </CreateSection>
        </SetInfoFields>

        <CreateSection title={t('createSet.previewSection')} theme={theme}>
          <SetPreviewCard
            title={draft.title}
            iconName={draft.iconName}
            colorId={draft.colorId}
            cardCount={validCardCount}
          />
        </CreateSection>

        {shownError && (
          <p role="alert" className="text-[14px] font-medium text-(--color-cs-red)">
            {t(shownError)}
          </p>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={createSet.isPending}
            className="flex h-14 flex-1 items-center justify-between rounded-[24px] px-6 text-[18px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.99] disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none md:h-[66px] md:rounded-[28px] md:text-[21px]"
            style={{ background: theme.accent, boxShadow: `0 8px 12px ${theme.shadowColor}` }}
          >
            <span>{createSet.isPending ? t('createSet.saving') : t('createSet.save')}</span>
            {!createSet.isPending && <Icon name="arrow.right" className="size-[19px]" />}
          </button>
          <button
            type="button"
            onClick={() => void guard.leave(() => navigate({ to: '/sets' }))}
            className="h-14 rounded-[24px] bg-(--color-surface) px-6 text-[15px] font-semibold transition-colors hover:bg-(--color-hover-wash) focus-visible:outline-none md:h-[66px]"
            style={{ color: theme.mutedTextColor }}
          >
            {t('createSet.cancel')}
          </button>
        </div>
      </div>
      <LeaveGuardDialog blocker={guard.blocker} />
    </ContentContainer>
  );
}
