import { useEffect, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ArrowsClockwise, CaretLeft, PencilSimple, Plus, Trash } from '@phosphor-icons/react';

import { ContentContainer } from '@/components/shell/ContentContainer';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import { EditSetScreen } from '@/components/create/EditSetScreen';
import { ThemedScreen } from '@/components/create/ThemedScreen';
import { Icon } from '@/components/primitives/Icon';
import { ExpandedCard } from '@/components/study/ExpandedCard';
import { StudyCard } from '@/components/study/StudyCard';
import { StudyControls } from '@/components/study/StudyControls';
import { RoundFinish } from '@/components/study/RoundFinish';
import { FilterTabs } from '@/components/study/FilterTabs';
import { CardListRow } from '@/components/study/CardListRow';
import { CardEditDialog } from '@/components/study/CardEditDialog';
import { useDeleteSet, useSetsQuery } from '@/hooks/useSets';
import { useStudySession } from '@/hooks/useStudySession';
import { type DealFrom } from '@/lib/cardDeal';
import { activeCard, counts, filteredCards, roundStats } from '@/lib/studySession';
import { recordOpenedSet } from '@/lib/recentSets';
import { speak } from '@/lib/speech';
import { themeForHex, type SetTheme } from '@/lib/setColors';
import type { Flashcard, FlashcardSet } from '@/lib/models';

export const Route = createFileRoute('/_authed/sets/$id')({
  /* ?edit=true opens straight into the form, so the pencil on a set card can
     get here without a second copy of the form on the list screen. */
  validateSearch: (search: Record<string, unknown>): { edit?: boolean } => ({
    edit: search.edit === true || search.edit === 'true' ? true : undefined,
  }),
  component: SetDetailPage,
});

function SetDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = Route.useParams();
  const { data: sets, isLoading, isError } = useSetsQuery();
  const { edit } = Route.useSearch();
  const [isEditing, setIsEditing] = useState(edit === true);

  const set = sets?.find((s) => s.id === id);
  const openedSetId = set?.id;

  /* Remembered for the home screen's "Continue learning" card. */
  useEffect(() => {
    if (openedSetId) recordOpenedSet(openedSetId);
  }, [openedSetId]);

  if (isLoading) {
    return (
      <ContentContainer>
        <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('sets.loading')}</p>
      </ContentContainer>
    );
  }

  /* A failed read is not a deleted set — saying so sends the reader off to
     re-create something that is still there. */
  if (isError) {
    return (
      <ContentContainer>
        <h1 className="mb-2 text-[26px] font-bold text-(--color-primary-blue-dark)">
          {t('sets.loadError')}
        </h1>
        <p className="mb-4 text-[15px] font-medium text-(--color-text-secondary)">
          {t('folders.loadErrorBody')}
        </p>
        <button
          type="button"
          onClick={() => void navigate({ to: '/sets' })}
          className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:outline-none"
        >
          {t('sets.backToSets')}
        </button>
      </ContentContainer>
    );
  }

  if (!set) {
    return (
      <ContentContainer>
        <h1 className="mb-2 text-[26px] font-bold text-(--color-primary-blue-dark)">
          {t('sets.notFoundTitle')}
        </h1>
        <button
          type="button"
          onClick={() => void navigate({ to: '/sets' })}
          className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:outline-none"
        >
          {t('sets.backToSets')}
        </button>
      </ContentContainer>
    );
  }

  /* Drop the flag once the form is open, so a later reload lands on the set
     itself rather than reopening the editor. */
  const closeEditor = () => {
    setIsEditing(false);
    void navigate({ to: '/sets/$id', params: { id }, search: {}, replace: true });
  };

  if (isEditing) return <EditSetScreen set={set} onClose={closeEditor} />;

  /* Keyed by set.id so the study session re-seeds only when the set changes. */
  return <StudyScreen key={set.id} set={set} onEdit={() => setIsEditing(true)} />;
}

function StudyScreen({ set, onEdit }: { set: FlashcardSet; onEdit: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const deleteSet = useDeleteSet();
  const { state, dispatch, addCard, saveEdit, deleteCard } = useStudySession(set);
  const [dialogCard, setDialogCard] = useState<Flashcard | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  /* Which side the next card gets dealt in from. Lives here because both the
     card's own swipe and the arrows under it move, and they must agree.
     Paging here records nothing — answering is the full-screen card's job. */
  const [dealFrom, setDealFrom] = useState<DealFrom>(null);
  const goNext = () => {
    setDealFrom('right');
    dispatch({ type: 'GO_NEXT' });
  };
  const goPrev = () => {
    setDealFrom('left');
    dispatch({ type: 'GO_PREV' });
  };
  const [pendingCardDelete, setPendingCardDelete] = useState<Flashcard | null>(null);
  const [isConfirmingSetDelete, setIsConfirmingSetDelete] = useState(false);

  const theme = themeForHex(set.colorHex);
  const card = activeCard(state);
  const stats = roundStats(state);
  const canPrev = stats.position > 1;
  const canNext = stats.position < stats.total;
  const c = counts(state);

  const openAdd = () => {
    setDialogCard(null);
    setDialogOpen(true);
  };
  const openEdit = (fc: Flashcard) => {
    setDialogCard(fc);
    setDialogOpen(true);
  };
  const handleSave = (fc: Flashcard) => {
    if (state.cards.some((x) => x.id === fc.id)) saveEdit(fc);
    else addCard(fc);
    setDialogOpen(false);
  };
  const confirmDeleteCard = () => {
    if (pendingCardDelete) deleteCard(pendingCardDelete.id);
    setPendingCardDelete(null);
  };
  const confirmDeleteSet = () => {
    deleteSet.mutate(set.id, { onSuccess: () => void navigate({ to: '/sets' }) });
  };

  const iconBtn =
    'grid size-11 place-items-center rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.06)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none';

  return (
    <ContentContainer fluid>
      {/* iOS repaints the whole detail screen in the set's color. */}
      <ThemedScreen background={theme.screenBackground} />

      {/* Header — back, the set's icon and title, and the set actions, all on
          one line. iOS gives the title a line of its own, but iOS is working
          with a phone's width; on a monitor that line left the title stranded
          under a row that was otherwise empty.

          Below sm the title drops to its own line anyway: back, the icon and
          two buttons leave about a hundred pixels on a 390px screen, which is
          a few characters of a name. */}
      <div className="mb-6 flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <button
          type="button"
          onClick={() => void navigate({ to: '/sets' })}
          aria-label={t('sets.backToSets')}
          className={`${iconBtn} order-1 shrink-0`}
          style={{ background: theme.fieldBackground, color: theme.titleColor }}
        >
          <CaretLeft size={18} weight="bold" />
        </button>

        <div className="order-2 ml-auto flex shrink-0 gap-2 sm:order-4 sm:ml-0">
          <button
            type="button"
            onClick={onEdit}
            aria-label={t('sets.edit')}
            className={iconBtn}
            style={{ background: theme.fieldBackground, color: theme.titleColor }}
          >
            <PencilSimple size={18} weight="bold" />
          </button>
          <button
            type="button"
            onClick={() => setIsConfirmingSetDelete(true)}
            aria-label={t('sets.delete')}
            className={iconBtn}
            style={{ background: theme.fieldBackground, color: 'var(--color-cs-red)' }}
          >
            <Trash size={18} weight="bold" />
          </button>
        </div>

        {/* A zero-height full-width item: the standard way to force a flex line
            break, here only on a phone. */}
        <div aria-hidden className="order-3 basis-full sm:hidden" />

        <span
          className="order-4 grid size-12 shrink-0 place-items-center rounded-2xl sm:order-2"
          style={{ background: theme.accent }}
        >
          <Icon
            name={set.icon.type === 'systemName' ? set.icon.value : 'rectangle.stack.fill'}
            className="size-6 text-white"
          />
        </span>
        <div className="order-5 flex min-w-0 flex-1 flex-col sm:order-3">
          <h1 className="truncate text-[28px] font-bold lg:text-[32px]" style={{ color: theme.titleColor }}>
            {set.title}
          </h1>
          {set.description && (
            <p className="truncate text-[15px] font-medium" style={{ color: theme.mutedTextColor }}>
              {set.description}
            </p>
          )}
        </div>
      </div>

      {/* Study area */}
      {state.cards.length === 0 ? (
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 rounded-3xl border border-(--color-surface)/80 bg-(--color-surface)/70 px-6 py-16 text-center shadow-[0_6px_16px_rgba(0,0,0,0.04)]">
          <span className="text-[16px] font-medium text-(--color-text-secondary)">
            {t('study.emptyPrompt')}
          </span>
          <AddCardButton theme={theme} onClick={openAdd} />
        </div>
      ) : state.isShowingRoundFinish ? (
        <RoundFinish
          known={stats.known}
          total={stats.total}
          learning={stats.learning}
          accent={theme.accent}
          onRepeatUnknown={() => dispatch({ type: 'REPEAT_UNKNOWN' })}
          onRestart={() => dispatch({ type: 'RESTART' })}
        />
      ) : card ? (
        <div className="mx-auto flex max-w-2xl flex-col gap-6">
          <StudyCard
            card={card}
            showTranslation={state.isShowingTranslation}
            theme={theme}
            isMastered={state.masteredCardIDs.has(card.id)}
            index={stats.position}
            total={stats.total}
            onFlip={() => dispatch({ type: 'FLIP' })}
            onToggleMastered={() => dispatch({ type: 'TOGGLE_MASTERED', cardId: card.id })}
            onSpeak={speak}
            onExpand={() => setIsExpanded(true)}
            onSwipeLeft={() => canNext && goNext()}
            onSwipeRight={() => canPrev && goPrev()}
            dealFrom={dealFrom}
          />
          <StudyControls
            onPrev={goPrev}
            onNext={goNext}
            onFlip={() => dispatch({ type: 'FLIP' })}
            canPrev={canPrev}
            canNext={canNext}
            isSuspended={isExpanded}
          />

          {/* Controls row — Track progress toggle (left), shuffle + edit
              (right), 1:1 with FlashcardSetDetailControlsView. */}
          <div className="flex items-center justify-between" style={{ color: theme.mutedTextColor }}>
            <div className="flex items-center gap-2.5">
              <span className="text-[13px] font-bold lg:text-[16px]">{t('study.trackProgress')}</span>
              <button
                type="button"
                role="switch"
                aria-checked={state.trackProgress}
                aria-label={t('study.trackProgress')}
                onClick={() => dispatch({ type: 'SET_TRACK_PROGRESS', value: !state.trackProgress })}
                className="relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none"
                style={{ background: state.trackProgress ? theme.accent : 'rgba(0,0,0,0.15)' }}
              >
                <span
                  className="absolute top-0.5 left-0.5 size-6 rounded-full bg-(--color-surface) shadow transition-transform"
                  style={{ transform: state.trackProgress ? 'translateX(20px)' : 'none' }}
                />
              </button>
            </div>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => dispatch({ type: 'SHUFFLE' })}
                aria-label={t('study.shuffle')}
                className="grid size-10 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none"
              >
                <ArrowsClockwise size={18} weight="bold" />
              </button>
              <span className="mx-1 h-6 w-px" style={{ background: theme.borderColor, opacity: 0.4 }} />
              <button
                type="button"
                onClick={() => openEdit(card)}
                aria-label={t('study.editCard')}
                className="grid size-10 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none"
              >
                <PencilSimple size={18} weight="bold" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Filter tabs + card list + add card (iOS: three stacked containers). */}
      <div className="mx-auto mt-8 flex max-w-2xl flex-col gap-4">
        <FilterTabs
          value={state.selectedFilter}
          counts={c}
          theme={theme}
          onChange={(filter) => dispatch({ type: 'SELECT_FILTER', filter })}
        />

        <div
          className="overflow-hidden rounded-[22px]"
          style={{ background: theme.sectionBackground, boxShadow: `0 6px 12px ${theme.shadowColor}` }}
        >
          {filteredCards(state).map((fc, i) => (
            <div key={fc.id}>
              {i > 0 && (
                <div className="mx-4 h-px" style={{ background: theme.borderColor, opacity: 0.3 }} />
              )}
              <CardListRow
                card={fc}
                index={i}
                theme={theme}
                isMastered={state.masteredCardIDs.has(fc.id)}
                onToggleMastered={() => dispatch({ type: 'TOGGLE_MASTERED', cardId: fc.id })}
                onEdit={() => openEdit(fc)}
                onDelete={() => setPendingCardDelete(fc)}
              />
            </div>
          ))}
        </div>

        <AddCardButton theme={theme} onClick={openAdd} />
      </div>

      <CardEditDialog
        key={dialogCard?.id ?? 'new'}
        card={dialogCard}
        setId={set.id}
        open={dialogOpen}
        onSave={handleSave}
        onClose={() => setDialogOpen(false)}
      />

      {/* The only place a card's image and example sentence are ever shown. */}
      <ExpandedCard
        open={isExpanded}
        state={state}
        theme={theme}
        dispatch={dispatch}
        onClose={() => setIsExpanded(false)}
      />

      {pendingCardDelete && (
        <ConfirmDialog
          title={t('study.deleteCardTitle')}
          body={t('study.deleteCardConfirm')}
          onConfirm={confirmDeleteCard}
          onCancel={() => setPendingCardDelete(null)}
        />
      )}

      {isConfirmingSetDelete && (
        <ConfirmDialog
          title={t('sets.deleteTitle')}
          body={t('sets.deleteConfirm', { title: set.title })}
          isBusy={deleteSet.isPending}
          onConfirm={confirmDeleteSet}
          onCancel={() => setIsConfirmingSetDelete(false)}
        />
      )}
    </ContentContainer>
  );
}

function AddCardButton({ theme, onClick }: { theme?: SetTheme; onClick: () => void }) {
  const { t } = useTranslation();
  // iOS FlashcardSetDetailAddButton: solid section fill, 1px accent-tinted
  // border, title-coloured label — no dashed outline.
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-2 rounded-[18px] border py-[13px] text-[15px] font-semibold transition-transform hover:-translate-y-0.5 focus-visible:outline-none"
      style={
        theme
          ? {
              background: theme.sectionBackground,
              borderColor: `color-mix(in srgb, ${theme.borderColor} 35%, transparent)`,
              color: theme.titleColor,
              boxShadow: `0 5px 10px ${theme.shadowColor}`,
            }
          : undefined
      }
    >
      <Plus size={16} weight="bold" />
      {t('study.addCard')}
    </button>
  );
}
