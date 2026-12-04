/* AI Conversation session — /practice/speaking/conversation/session. Chat
   bubbles + mic/text input + hint + countdown timer → End → result. */
import { useEffect, useRef, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { AllowanceLocked } from '@/components/premium/AllowanceLocked';
import { hasAIAllowance } from '@/stores/premiumStore';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { MobileBackButton } from '@/components/shell/MobileBackButton';
import { PageHeader } from '@/components/shell/PageHeader';
import { Icon } from '@/components/primitives/Icon';
import { SpeakingInputBar } from '@/components/speaking/SpeakingInputBar';
import { ConversationResultView } from '@/components/speaking/ConversationResultView';
import { useSpeakingConversation } from '@/hooks/useSpeakingConversation';
import { findLanguage } from '@/lib/essayTypes';
import { ProgressBlobShape } from '@/components/home/blobs';
import {
  contextDescription,
  contextTitle,
  type ConversationLength,
  type SpeakingContext,
} from '@/lib/speakingTypes';

const ACCENT = 'var(--color-primary-blue)';

export const Route = createFileRoute('/_authed/practice/speaking/conversation/session')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { lang: string; level: string; length: ConversationLength; ctx: string } => ({
    lang: String(search.lang ?? 'english'),
    level: String(search.level ?? 'B1'),
    length: (['short', 'medium', 'long'].includes(String(search.length))
      ? String(search.length)
      : 'short') as ConversationLength,
    ctx: String(search.ctx ?? ''),
  }),
  component: ConversationSessionScreen,
});

function ConversationSessionScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lang, level, length, ctx } = Route.useSearch();
  /* Decided once, on arrival: a conversation already under way is not cut
     off when its own first reply spends the last free one. */
  const [locked] = useState(() => !hasAIAllowance('conversation'));
  const exit = () => void navigate({ to: '/practice/speaking' });

  let context: SpeakingContext | null = null;
  try {
    context = ctx ? (JSON.parse(ctx) as SpeakingContext) : null;
  } catch {
    context = null;
  }

  if (!context) {
    return (
      <ContentContainer fluid>
        <p role="alert" className="py-16 text-center text-[15px] font-medium text-(--color-cs-red)">
          {t('speaking.conversation.startError')}
        </p>
      </ContentContainer>
    );
  }

  if (locked) {
    return (
      <ContentContainer fluid>
        <AllowanceLocked kind="conversation" backLabel={t('premium.locked.back')} onBack={exit} />
      </ContentContainer>
    );
  }

  return (
    <ConversationSession
      languageId={lang}
      level={level}
      length={length}
      context={context}
      onExit={exit}
    />
  );
}

function ConversationSession({
  languageId,
  level,
  length,
  context,
  onExit,
}: {
  languageId: string;
  level: string;
  length: ConversationLength;
  context: SpeakingContext;
  onExit: () => void;
}) {
  const { t } = useTranslation();
  const convo = useSpeakingConversation({ languageId, level, length, context });
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [convo.messages.length, convo.partialTranscript]);

  const mmss = (v: number) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;

  if (convo.finished) {
    return (
      <ContentContainer fluid>
        <PageHeader title={contextTitle(context)} subtitle={t('speaking.conversation.title')} />
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
          <MobileBackButton label={t('nav.speaking')} onClick={onExit} />
          {convo.isGeneratingFeedback || !convo.feedback ? (
            <p className="py-16 text-center text-[15px] font-medium text-(--color-text-secondary)">
              {t('speaking.result.generating')}
            </p>
          ) : (
            <ConversationResultView
              feedback={convo.feedback}
              subtitle={contextTitle(context)}
              chips={[findLanguage(languageId).title, level, t('speaking.conversation.title')]}
              accentColor={ACCENT}
              fallbackReason={convo.feedbackReason}
              onBack={onExit}
            />
          )}
        </div>
      </ContentContainer>
    );
  }

  return (
    <ContentContainer fluid>
      <PageHeader
        title={contextTitle(context)}
        subtitle={t('speaking.conversation.title')}
        actions={
          <span
            className={`rounded-2xl px-4 py-2 text-[14px] font-bold tabular-nums ${
              convo.remainingSeconds < 60
                ? 'bg-(--color-cs-red)/10 text-(--color-cs-red)'
                : 'bg-(--color-goal-bg) text-(--color-primary-blue-dark)'
            }`}
          >
            {mmss(convo.remainingSeconds)}
          </span>
        }
      />

      <div className="mx-auto flex min-h-[calc(100dvh-13rem)] w-full max-w-2xl flex-col gap-4">
        <div className="flex items-center justify-between sm:justify-end">
          <MobileBackButton label={t('nav.speaking')} onClick={onExit} />
          <button
            type="button"
            onClick={convo.endConversation}
            className="h-9 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 text-[13px] font-semibold text-(--color-cs-text-muted) transition-colors hover:bg-(--color-hover-wash)"
          >
            {t('speaking.conversation.end')}
          </button>
        </div>

        {convo.errorBanner && (
          <div className="flex items-center justify-between rounded-2xl bg-(--color-accent-amber)/10 px-4 py-2">
            <span className="text-[13px] font-medium text-(--color-accent-amber-text)">{convo.errorBanner}</span>
            <button type="button" onClick={convo.clearError} aria-label={t('speaking.conversation.dismiss')}>
              <Icon name="xmark" className="size-[14px] text-(--color-accent-amber-text)" />
            </button>
          </div>
        )}

        {/* Scenario/topic card (ConversationScenarioCardView) — sits above the
            chat and gives context, so the screen isn't an empty chat. */}
        <div className="relative overflow-hidden rounded-[22px] border border-(--color-surface)/90 bg-(--color-goal-bg) p-4 shadow-[0_8px_16px_rgba(0,0,0,0.05)]">
          <ProgressBlobShape
            color="var(--color-blob-blue)"
            opacity={0.35}
            className="pointer-events-none absolute -top-2 right-0 h-[80px] w-[110px]"
          />
          <div className="relative flex flex-col gap-2.5">
            <div className="flex flex-col gap-1">
              <span className="text-[16px] font-bold text-(--color-primary-blue-dark)">
                {contextTitle(context)}
              </span>
              <span className="line-clamp-3 text-[13px] font-medium text-(--color-text-secondary)">
                {contextDescription(context)}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[findLanguage(languageId).title, level].map((chip) => (
                <span
                  key={chip}
                  className="rounded-full bg-(--color-primary-blue)/10 px-2.5 py-1 text-[11px] font-bold text-(--color-primary-blue)"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Chat — grows to fill the height so the input sits at the bottom like
            a real chat. AI bubble (light blue) with an avatar circle on the
            left, user bubble (accent) on the right (ConversationMessageBubbleView). */}
        <div className="flex flex-1 flex-col gap-3">
          {convo.messages.map((m, i) =>
            m.role === 'ai' ? (
              <div key={i} className="flex items-end gap-2 self-start pr-11">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-(--color-primary-blue)/10">
                  <Icon name="bubble.left.and.bubble.right.fill" className="size-[15px] text-(--color-primary-blue)" />
                </span>
                <div className="rounded-2xl bg-(--color-chat-bubble) px-4 py-2.5 text-[14px] font-medium text-(--color-primary-blue-dark)">
                  {m.text}
                </div>
              </div>
            ) : (
              <div
                key={i}
                className="max-w-[85%] self-end rounded-2xl bg-(--color-primary-blue) px-4 py-2.5 text-[14px] font-medium text-white"
              >
                {m.text}
              </div>
            ),
          )}
          {convo.state === 'processing' && (
            <div className="flex items-end gap-2 self-start pr-11">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-(--color-primary-blue)/10">
                <Icon name="bubble.left.and.bubble.right.fill" className="size-[15px] text-(--color-primary-blue)" />
              </span>
              <div className="rounded-2xl bg-(--color-chat-bubble) px-4 py-2.5 text-[14px] font-medium text-(--color-muted-text)">
                …
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Hint */}
        {convo.hint && (
          <div className="rounded-2xl border border-(--color-primary-blue)/30 bg-(--color-primary-blue)/5 px-4 py-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wide text-(--color-primary-blue)">
              {t('speaking.conversation.hint')}
            </span>
            <p className="text-[14px] font-medium text-(--color-primary-blue-dark)">{convo.hint}</p>
          </div>
        )}

        <div className="sticky bottom-4 flex flex-col gap-2">
          <SpeakingInputBar
            state={convo.state}
            partialTranscript={convo.partialTranscript}
            speechSupported={convo.speechSupported}
            accentColor={ACCENT}
            onToggleMic={convo.toggleMic}
            onSendText={convo.sendMessage}
          />
          <button
            type="button"
            onClick={() => void convo.requestHint()}
            disabled={convo.isRequestingHint}
            className="h-10 w-fit rounded-2xl border border-(--color-primary-blue)/35 bg-(--color-surface) px-4 text-[13px] font-semibold text-(--color-primary-blue) transition-colors hover:bg-(--color-primary-blue)/5 disabled:opacity-60"
          >
            {convo.isRequestingHint ? t('speaking.conversation.hintLoading') : t('speaking.conversation.getHint')}
          </button>
        </div>
      </div>
    </ContentContainer>
  );
}
