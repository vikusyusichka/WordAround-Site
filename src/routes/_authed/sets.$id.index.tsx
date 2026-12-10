import { useEffect, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowUUpLeft,
  ArrowsClockwise,
  Brain,
  CaretLeft,
  CopySimple,
  Exam,
  PencilSimple,
  Plus,
  ShareNetwork,
  Trash,
} from '@phosphor-icons/react';

import { ContentContainer } from '@/components/shell/ContentContainer';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import { EditSetScreen } from '@/components/create/EditSetScreen';
import { ThemedScreen } from '@/components/create/ThemedScreen';
import { Icon } from '@/components/primitives/Icon';
import { ExpandedCard } from '@/components/study/ExpandedCard';
import { StudyCard } from '@/components/study/StudyCard';
import { StudyControls } from '@/components/study/StudyControls';
import { StudyProgress } from '@/components/study/StudyProgress';
import { RoundFinish } from '@/components/study/RoundFinish';
import { FilterTabs } from '@/components/study/FilterTabs';
import { CardListRow } from '@/components/study/CardListRow';
import { CardEditDialog } from '@/components/study/CardEditDialog';
import { SetShareDialog } from '@/components/share/SetShareDialog';
import { progressScopeFor, useCardProgress } from '@/hooks/useCardProgress';
import { useDeleteSet } from '@/hooks/useSets';
import { useKeepSharedCopyFresh, useSaveSharedCopy } from '@/hooks/useSharedSets';
import { useStudySession } from '@/hooks/useStudySession';
import { useStudySet } from '@/hooks/useStudySet';
import { dealFromOutcome, type DealFrom } from '@/lib/cardDeal';
import type { AnswerOutcome } from '@/lib/cardProgress';
import { recordOpenedSet } from '@/lib/recentSets';
import { speak } from '@/lib/speech';
import { themeForHex, type SetTheme } from '@/lib/setColors';
import type { Flashcard, FlashcardSet } from '@/lib/models';

/* `sets.$id.index` rather than `sets.$id`: Memorize lives at /sets/$id/memorize,
   and a flat `sets.$id.tsx` beside it would become its parent layout — with no
   Outlet, the set page would render in place of Memorize. */
export const Route = createFileRoute('/_authed/sets/$id/')({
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
  /* One of mine, or someone else's opened from a share link. */
  const { set, isOwner, isLoading, isError } = useStudySet(id);
  const { edit } = Route.useSearch();
  const [isEditing, setIsEditing] = useState(edit === true);

  const openedSetId = isOwner ? set?.id : undefined;

  /* Remembered for the home screen's "Continue learning" card, which lists
     my own sets only. */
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
    return navigate({ to: '/sets/$id', params: { id }, search: {}, replace: true });
  };

  if (isEditing && isOwner) return <EditSetScreen set={set} onClose={closeEditor} />;

  /* Keyed by set.id so the study session re-seeds only when the set changes. */
  return (
    <StudyScreenLoader
      key={set.id}
      set={set}
      readOnly={!isOwner}
      onEdit={() => setIsEditing(true)}
    />
  );
}

interface StudyScreenProps {
  set: FlashcardSet;
  /** Someone else's shared set: study it, but no editing, sharing or deleting. */
  readOnly: boolean;
  onEdit: () => void;
}

/* The round opens where the learner left off, so it needs the saved progress
   before it starts. Usually already cached; a moment's wait otherwise. */
function StudyScreenLoader(props: StudyScreenProps) {
  const { t } = useTranslation();
  const progress = useCardProgress(props.set.id, progressScopeFor(props.set));
  /* Only the first read is waited for. When it fails the round starts from
     empty, and the screen's own hooks then ask again — that new attempt must
     not put "Loading…" back, or it swaps the screen out, the read fails again
     and the screen comes back to ask again, round and round. */
  const [started, setStarted] = useState(false);
  if (!started && !progress.isLoading) setStarted(true);
  if (!started && progress.isLoading) {
    return (
      <ContentContainer>
        <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('sets.loading')}</p>
      </ContentContainer>
    );
  }
  return <StudyScreen {...props} />;
}

function StudyScreen({ set, readOnly, onEdit }: StudyScreenProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const deleteSet = useDeleteSet();
  const saveCopy = useSaveSharedCopy();
  const [isSharing, setIsSharing] = useState(false);
  /* A shared set changed on the iPhone has an out-of-date copy; catch it up. */
  useKeepSharedCopyFresh(readOnly ? undefined : set);
  const study = useStudySession(set);
  const { state, card, stats, addCard, saveEdit, deleteCard } = study;
  const [dialogCard, setDialogCard] = useState<Flashcard | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isConfirmingRestart, setIsConfirmingRestart] = useState(false);
  /* Which side the next card gets dealt in from. Lives here because both the
     card's own swipe and the buttons under it move, and they must agree. */
  const [dealFrom, setDealFrom] = useState<DealFrom>(null);
  const goNext = () => {
    setDealFrom('right');
    study.goNext();
  };
  const goPrev = () => {
    setDealFrom('left');
    study.goPrev();
  };
  /* The same answer the full-screen card gives, through the same controller —
     so the two can never sort a card differently. */
  const answer = (outcome: AnswerOutcome) => {
    if (!card || state.isShowingRoundFinish) return;
    setDealFrom(dealFromOutcome(outcome));
    study.answer(outcome);
  };
  const undo = () => {
    if (!study.canGoBack) return;
    setDealFrom('left');
    study.back();
  };
  const [pendingCardDelete, setPendingCardDelete] = useState<Flashcard | null>(null);
  const [isConfirmingSetDelete, setIsConfirmingSetDelete] = useState(false);

  const theme = themeForHex(set.colorHex);
  const isAnswering = state.trackProgress;
  const showRoundFinish = isAnswering && state.isShowingRoundFinish;
  const canPrev = stats.position > 1;
  const canNext = stats.position < stats.total;
  const c = study.counts;
  /* Something on top owns the keyboard: the arrows must not sort cards behind
     a dialog or behind the full-screen card. */
  const keysSuspended =
    isExpanded ||
    isSharing ||
    dialogOpen ||
    isConfirmingRestart ||
    isConfirmingSetDelete ||
    pendingCardDelete !== null;
  const confirmRestart = () => {
    study.restart();
    setIsConfirmingRestart(false);
  };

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
  const handleSaveCopy = () => {
    saveCopy.mutate(set, {
      onSuccess: (copy) => void navigate({ to: '/sets/$id', params: { id: copy.id } }),
    });
  };
  /* Back from someone else's set goes to where it was opened from. */
  const goBack = () =>
    readOnly
      ? void navigate({ to: '/s/$setId', params: { setId: set.id } })
      : void navigate({ to: '/sets' });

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

          Below sm the set actions take a line of their own above: back, the
          icon and the buttons left about a hundred pixels on a 390px screen,
          which is a few characters of a name. Back stays on the title's line,
          left of it, as on every other screen. */}
      <div className="mb-6 flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <button
          type="button"
          onClick={goBack}
          aria-label={readOnly ? t('sharedSet.back') : t('sets.backToSets')}
          className={`${iconBtn} order-4 shrink-0 sm:order-1`}
          style={{ background: theme.fieldBackground, color: theme.titleColor }}
        >
          <CaretLeft size={18} weight="bold" />
        </button>

        <div className="order-1 ml-auto flex shrink-0 gap-2 sm:order-4 sm:ml-0">
          {readOnly ? (
            <button
              type="button"
              onClick={handleSaveCopy}
              disabled={saveCopy.isPending}
              className="flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-bold shadow-[0_2px_6px_rgba(0,0,0,0.06)] transition-transform hover:-translate-y-0.5 disabled:opacity-60 focus-visible:outline-none"
              style={{ background: theme.fieldBackground, color: theme.titleColor }}
            >
              <CopySimple size={18} weight="bold" aria-hidden />
              {saveCopy.isPending ? t('sharedSet.saving') : t('sharedSet.saveCopy')}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setIsSharing(true)}
                aria-label={t('share.button')}
                title={t('share.button')}
                className={iconBtn}
                style={{ background: theme.fieldBackground, color: theme.titleColor }}
              >
                <ShareNetwork size={18} weight="bold" />
              </button>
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
            </>
          )}
        </div>

        {/* A zero-height full-width item: the standard way to force a flex line
            break, here only on a phone. */}
        <div aria-hidden className="order-3 basis-full sm:hidden" />

        <span
          className="order-5 grid size-12 shrink-0 place-items-center rounded-2xl sm:order-2"
          style={{ background: theme.accent }}
        >
          <Icon
            name={set.icon.type === 'systemName' ? set.icon.value : 'rectangle.stack.fill'}
            className="size-6 text-white"
          />
        </span>
        <div className="order-6 flex min-w-0 flex-1 flex-col sm:order-3">
          <h1 className="truncate text-[28px] font-bold lg:text-[32px]" style={{ color: theme.titleColor }}>
            {set.title}
          </h1>
          {set.description && (
            <p className="truncate text-[15px] font-medium" style={{ color: theme.mutedTextColor }}>
              {set.description}
            </p>
          )}
          {set.sharedFrom && (
            <p className="truncate text-[14px] font-semibold" style={{ color: theme.mutedTextColor }}>
              {t('sharedSet.byAuthor', {
                name: set.sharedFrom.ownerName || t('sharedSet.unknownAuthor'),
              })}
            </p>
          )}
        </div>
      </div>

      {saveCopy.isError && (
        <p role="alert" className="mx-auto mb-4 max-w-2xl text-[14px] font-semibold text-(--color-cs-red)">
          {t('sharedSet.saveError')}
        </p>
      )}

      {/* Study area */}
      {state.cards.length === 0 ? (
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 rounded-3xl border border-(--color-surface)/80 bg-(--color-surface)/70 px-6 py-16 text-center shadow-[0_6px_16px_rgba(0,0,0,0.04)]">
          <span className="text-[16px] font-medium text-(--color-text-secondary)">
            {readOnly ? t('sharedSet.noCards') : t('study.emptyPrompt')}
          </span>
          {!readOnly && <AddCardButton theme={theme} onClick={openAdd} />}
        </div>
      ) : card ? (
        <div className="mx-auto flex max-w-2xl flex-col gap-6">
          {showRoundFinish ? (
            /* Every card of the round is sorted. The summary takes the card's
               place, while the switch and the buttons below stay where they
               are, so turning progress off is still one click away. */
            <RoundFinish
              known={stats.known}
              total={stats.total}
              learning={stats.learning}
              canStudyLearning={study.learningCount > 0}
              theme={theme}
              onStudyLearning={study.studyLearning}
              onRestart={() => setIsConfirmingRestart(true)}
            />
          ) : (
            <>
              <StudyCard
                card={card}
                showTranslation={state.isShowingTranslation}
                theme={theme}
                isMastered={study.statuses[card.id] === 'mastered'}
                index={stats.position}
                total={stats.total}
                onFlip={study.flip}
                onToggleMastered={() => study.toggleMastered(card.id)}
                onSpeak={speak}
                onExpand={() => setIsExpanded(true)}
                /* Answering: right = Know, left = Don't know (as full screen).
                   Paging: a carousel, where left brings the next card. */
                onSwipeLeft={() => (isAnswering ? answer('unknown') : canNext && goNext())}
                onSwipeRight={() => (isAnswering ? answer('known') : canPrev && goPrev())}
                dealFrom={dealFrom}
              />
              <StudyControls
                mode={isAnswering ? 'answer' : 'page'}
                onPrev={goPrev}
                onNext={goNext}
                onFlip={study.flip}
                onKnow={() => answer('known')}
                onDontKnow={() => answer('unknown')}
                onUndo={undo}
                canPrev={canPrev}
                canNext={canNext}
                isSuspended={keysSuspended}
              />
              {isAnswering && <StudyProgress stats={stats} theme={theme} compact />}
            </>
          )}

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
                onClick={() => study.setTrackProgress(!state.trackProgress)}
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
              {isAnswering && (
                <button
                  type="button"
                  onClick={undo}
                  disabled={!study.canGoBack}
                  aria-label={t('study.previousCard')}
                  title={`${t('study.previousCard')} (Ctrl+Z)`}
                  className="grid size-10 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none disabled:pointer-events-none disabled:opacity-35"
                >
                  <ArrowUUpLeft size={18} weight="bold" />
                </button>
              )}
              <button
                type="button"
                onClick={study.shuffle}
                aria-label={t('study.shuffle')}
                className="grid size-10 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none"
              >
                <ArrowsClockwise size={18} weight="bold" />
              </button>
              {!readOnly && (
                <>
                  <span
                    className="mx-1 h-6 w-px"
                    style={{ background: theme.borderColor, opacity: 0.4 }}
                  />
                  <button
                    type="button"
                    onClick={() => openEdit(card)}
                    aria-label={t('study.editCard')}
                    className="grid size-10 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none"
                  >
                    <PencilSimple size={18} weight="bold" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Memorize: a guided session (choice, then typing) that writes to
              the same progress as the cards above. Test: a marked test that
              changes no progress. */}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void navigate({ to: '/sets/$id/memorize', params: { id: set.id } })}
              className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[18px] text-[16px] font-bold text-white transition-transform hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none"
              style={{ background: theme.accent, boxShadow: `0 8px 16px ${theme.shadowColor}` }}
            >
              <Brain size={20} weight="fill" aria-hidden />
              {t('memorize.open')}
            </button>
            <button
              type="button"
              onClick={() => void navigate({ to: '/sets/$id/test', params: { id: set.id } })}
              className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[18px] text-[16px] font-bold transition-transform hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none"
              style={{
                background: theme.sectionBackground,
                color: theme.titleColor,
                boxShadow: `0 8px 16px ${theme.shadowColor}`,
              }}
            >
              <Exam size={20} weight="fill" aria-hidden style={{ color: theme.accent }} />
              {t('setTest.open')}
            </button>
          </div>
        </div>
      ) : null}

      {/* Filter tabs + card list + add card (iOS: three stacked containers). */}
      <div className="mx-auto mt-8 flex max-w-2xl flex-col gap-4">
        <FilterTabs
          value={state.selectedFilter}
          counts={c}
          theme={theme}
          onChange={study.selectFilter}
        />

        {/* No overflow clipping: a row's "⋯" menu opens past the list's edge
            for the last cards. Nothing inside paints to the corners. */}
        <div
          className="rounded-[22px]"
          style={{ background: theme.sectionBackground, boxShadow: `0 6px 12px ${theme.shadowColor}` }}
        >
          {study.listedCards.map((fc, i) => (
            <div key={fc.id}>
              {i > 0 && (
                <div className="mx-4 h-px" style={{ background: theme.borderColor, opacity: 0.3 }} />
              )}
              <CardListRow
                card={fc}
                index={i}
                theme={theme}
                isMastered={study.statuses[fc.id] === 'mastered'}
                onToggleMastered={() => study.toggleMastered(fc.id)}
                onEdit={readOnly ? undefined : () => openEdit(fc)}
                onDelete={readOnly ? undefined : () => setPendingCardDelete(fc)}
              />
            </div>
          ))}
        </div>

        {!readOnly && <AddCardButton theme={theme} onClick={openAdd} />}
      </div>

      {!readOnly && (
        <CardEditDialog
          key={dialogCard?.id ?? 'new'}
          card={dialogCard}
          setId={set.id}
          open={dialogOpen}
          onSave={handleSave}
          onClose={() => setDialogOpen(false)}
        />
      )}

      {isSharing && <SetShareDialog set={set} onClose={() => setIsSharing(false)} />}

      {/* The only place a card's image and example sentence are ever shown. */}
      <ExpandedCard
        open={isExpanded}
        study={study}
        theme={theme}
        onClose={() => setIsExpanded(false)}
        onRequestRestart={() => setIsConfirmingRestart(true)}
        isSuspended={isConfirmingRestart}
      />

      {isConfirmingRestart && (
        <ConfirmDialog
          title={t('study.restartConfirmTitle')}
          body={t('study.restartConfirmBody')}
          confirmLabel={t('study.restartConfirmAction')}
          /* Above the full-screen card (z-[70]), which can ask for it too. */
          layerClassName="z-[80]"
          onConfirm={confirmRestart}
          onCancel={() => setIsConfirmingRestart(false)}
        />
      )}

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
