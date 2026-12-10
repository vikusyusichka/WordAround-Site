/* /s/<setId> — a set someone shared, as anyone with the link sees it.

   Open to visitors without an account: they can read every card. Studying
   (with progress) and saving a copy need an account; those buttons take a
   visitor through sign-in and back. The owner sees the same page, as others
   see it, with a way back to their own copy. */
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Brain, Cards, CopySimple, Exam, SpeakerHigh } from '@phosphor-icons/react';

import { ThemedScreen } from '@/components/create/ThemedScreen';
import { AuthorLink } from '@/components/share/AuthorLink';
import { SharedPageStatus } from '@/components/share/SharedPageStatus';
import { Icon } from '@/components/primitives/Icon';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useGoToSignIn } from '@/hooks/useGoToSignIn';
import { useSaveSharedCopy, useSharedSet } from '@/hooks/useSharedSets';
import { passHomework, type HomeworkSearch } from '@/lib/assignments/model';
import type { Flashcard } from '@/lib/models';
import { themeForHex, type SetTheme } from '@/lib/setColors';
import { speakSequence } from '@/lib/speech';
import { useSessionStore } from '@/stores/sessionStore';

/** `homework`: reached from a folder set-test assignment — the Test button
    hands it on, so the test asks for the questions the teacher set. */
export const SharedSetPage = ({ setId, homework }: { setId: string; homework?: HomeworkSearch }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const goToSignIn = useGoToSignIn();
  const shared = useSharedSet(setId);
  const saveCopy = useSaveSharedCopy();
  const uid = useSessionStore((s) => (s.state.kind === 'authenticated' ? s.state.user.uid : null));

  if (shared.isLoading) {
    return <SharedPageStatus kind="loading" loadingText={t('sharedSet.loading')} />;
  }
  if (shared.isError) {
    return <SharedPageStatus kind="error" onRetry={() => void shared.refetch()} />;
  }
  if (!shared.data) {
    return <SharedPageStatus kind="notFound" title={t('sharedSet.notFoundTitle')} />;
  }

  const set = shared.data;
  const theme = themeForHex(set.colorHex);
  const isMine = uid !== null && uid === set.ownerId;

  const handleSaveCopy = () => {
    if (!uid) {
      goToSignIn();
      return;
    }
    saveCopy.mutate(set, {
      onSuccess: (copy) => void navigate({ to: '/sets/$id', params: { id: copy.id } }),
    });
  };

  const primaryButton =
    'flex h-[52px] items-center justify-center gap-2.5 rounded-[18px] px-6 text-[16px] font-bold transition-transform hover:-translate-y-0.5 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none';

  return (
    <ContentContainer>
      <ThemedScreen background={theme.screenBackground} />

      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div className="flex items-center gap-4">
          <span
            className="grid size-14 shrink-0 place-items-center rounded-2xl"
            style={{ background: theme.accent }}
          >
            <Icon
              name={set.icon.type === 'systemName' ? set.icon.value : 'rectangle.stack.fill'}
              className="size-7 text-white"
            />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h1
              className="text-[28px] leading-tight font-bold break-words lg:text-[32px]"
              style={{ color: theme.titleColor }}
            >
              {set.title}
            </h1>
            <p className="text-[14px] font-semibold" style={{ color: theme.mutedTextColor }}>
              <AuthorLink ownerId={set.ownerId} ownerName={set.ownerName} /> ·{' '}
              {t('sets.cardCount', { count: set.cardCount })}
            </p>
          </div>
        </div>

        {set.description && (
          <p className="text-[16px] leading-[1.5] font-medium" style={{ color: theme.mutedTextColor }}>
            {set.description}
          </p>
        )}

        {isMine && (
          <div
            className="flex flex-wrap items-center gap-3 rounded-[18px] px-4 py-3"
            style={{ background: theme.sectionBackground }}
          >
            <span className="flex-1 text-[14px] font-semibold" style={{ color: theme.titleColor }}>
              {t('sharedSet.yours')}
            </span>
            <Link
              to="/sets/$id"
              params={{ id: set.id }}
              className="rounded-xl px-3 py-2 text-[14px] font-bold focus-visible:outline-none"
              style={{ color: theme.accent }}
            >
              {t('sharedSet.openYours')}
            </Link>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {/* Study, Memorize and Test are /sets/<id>: the signed-in area, so a
              visitor is sent to sign in on the way and lands back on them. */}
          <Link
            to="/sets/$id"
            params={{ id: set.id }}
            className={`${primaryButton} text-white`}
            style={{ background: theme.accent, boxShadow: `0 8px 16px ${theme.shadowColor}` }}
          >
            <Cards size={20} weight="fill" aria-hidden />
            {t('sharedSet.study')}
          </Link>
          <Link
            to="/sets/$id/memorize"
            params={{ id: set.id }}
            className={primaryButton}
            style={{ background: theme.sectionBackground, color: theme.titleColor }}
          >
            <Brain size={20} weight="fill" aria-hidden />
            {t('memorize.open')}
          </Link>
          <Link
            to="/sets/$id/test"
            params={{ id: set.id }}
            search={passHomework(homework) ?? {}}
            className={`${primaryButton} sm:col-span-2`}
            style={{ background: theme.sectionBackground, color: theme.titleColor }}
          >
            <Exam size={20} weight="fill" aria-hidden style={{ color: theme.accent }} />
            {t('setTest.open')}
          </Link>
        </div>

        {!isMine && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleSaveCopy}
              disabled={saveCopy.isPending}
              className="flex h-11 items-center justify-center gap-2 self-start rounded-2xl border px-5 text-[15px] font-semibold transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:outline-none"
              style={{ borderColor: theme.softBorderColor, color: theme.titleColor }}
            >
              <CopySimple size={18} weight="bold" aria-hidden />
              {saveCopy.isPending ? t('sharedSet.saving') : t('sharedSet.saveCopy')}
            </button>
            {saveCopy.isError && (
              <p role="alert" className="text-[14px] font-semibold text-(--color-cs-red)">
                {t('sharedSet.saveError')}
              </p>
            )}
            {!uid && (
              <p className="text-[14px] font-medium" style={{ color: theme.mutedTextColor }}>
                {t('sharedSet.signInHint')}
              </p>
            )}
          </div>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-[19px] font-bold" style={{ color: theme.titleColor }}>
            {t('sharedSet.cardsHeading')}
          </h2>
          <div
            className="overflow-hidden rounded-[22px]"
            style={{ background: theme.sectionBackground, boxShadow: `0 6px 12px ${theme.shadowColor}` }}
          >
            {set.cards.map((card, i) => (
              <div key={card.id}>
                {i > 0 && (
                  <div className="mx-4 h-px" style={{ background: theme.borderColor, opacity: 0.3 }} />
                )}
                <SharedCardRow card={card} theme={theme} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </ContentContainer>
  );
};

/* A read-only card row: no progress and no editing, just what is on it. */
const SharedCardRow = ({ card, theme }: { card: Flashcard; theme: SetTheme }) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-3 px-4 py-3.5">
      {card.imageURL && (
        <img src={card.imageURL} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[16px] font-bold break-words" style={{ color: theme.titleColor }}>
          {card.word}
        </span>
        <span className="text-[15px] font-medium break-words" style={{ color: theme.mutedTextColor }}>
          {card.translation}
        </span>
        {card.example.trim().length > 0 && (
          <span
            className="mt-1 rounded-xl px-3 py-1.5 text-[13px] leading-[1.45] font-medium"
            style={{ background: theme.softAccent, color: theme.accentText }}
          >
            {card.example}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() =>
          speakSequence([
            { text: card.word, lang: 'en-US' },
            { text: card.translation, lang: 'uk-UA' },
          ])
        }
        aria-label={t('study.speak')}
        className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-(--color-hover-wash) focus-visible:outline-none"
        style={{ color: theme.mutedTextColor }}
      >
        <SpeakerHigh size={16} weight="bold" />
      </button>
    </div>
  );
};
