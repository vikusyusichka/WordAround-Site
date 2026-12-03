/* /t/<testId> — one of someone's own tests, as anyone with the link sees it:
   what it is (sections, questions, timer) and a button to take it. Reading it
   needs no account; taking it does, since the author sees who took it and
   how it went — the button goes through sign-in and comes back to the test. */
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { SECTION_ICONS } from '@/components/customTests/display';
import { CARD, PRIMARY_BUTTON } from '@/components/exams/ui';
import { Icon } from '@/components/primitives/Icon';
import { AuthorLink } from '@/components/share/AuthorLink';
import { SharedPageStatus } from '@/components/share/SharedPageStatus';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { PageHeader } from '@/components/shell/PageHeader';
import { usePublicTest } from '@/hooks/useCustomTests';
import { questionCount } from '@/lib/customTests/model';
import { findLanguage } from '@/lib/essayTypes';
import { useSessionStore } from '@/stores/sessionStore';

/* A private test is refused to everyone but its author: to the reader that is
   the same as a link that leads nowhere. */
const isRefused = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === 'permission-denied';

export const SharedTestPage = ({ testId }: { testId: string }) => {
  const { t } = useTranslation();
  const test = usePublicTest(testId);
  const uid = useSessionStore((s) => (s.state.kind === 'authenticated' ? s.state.user.uid : null));

  if (test.isLoading) {
    return <SharedPageStatus kind="loading" loadingText={t('sharedTest.loading')} />;
  }
  if (test.isError && !isRefused(test.error)) {
    return <SharedPageStatus kind="error" onRetry={() => void test.refetch()} />;
  }
  if (!test.data) {
    return <SharedPageStatus kind="notFound" title={t('sharedTest.notFoundTitle')} />;
  }

  const data = test.data;
  const isMine = uid !== null && uid === data.ownerId;
  const facts = [
    findLanguage(data.languageId).title,
    t('exams.custom.summary', { sections: data.sections.length, questions: questionCount(data) }),
    data.timeLimitMinutes === null
      ? t('exams.custom.noTimer')
      : t('exams.custom.timeLimit', { m: data.timeLimitMinutes }),
  ];

  return (
    <ContentContainer>
      <PageHeader title={data.title} />
      <p className="-mt-3 mb-5 text-[15px] font-semibold text-(--color-text-secondary)">
        <AuthorLink ownerId={data.ownerId} ownerName={data.ownerName} />
      </p>

      <section className={`${CARD} flex flex-col gap-4`}>
        {data.description && (
          <p className="text-[15px] leading-relaxed font-medium whitespace-pre-line text-(--color-text-secondary)">
            {data.description}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {facts.map((fact) => (
            <span
              key={fact}
              className="rounded-full bg-(--color-primary-blue)/10 px-3 py-1 text-[13px] font-bold text-(--color-primary-blue)"
            >
              {fact}
            </span>
          ))}
        </div>
        <ol className="flex flex-col gap-2">
          {data.sections.map((section, i) => (
            <li
              key={section.id}
              className="flex items-center gap-3 text-[15px] font-semibold text-(--color-primary-blue-dark)"
            >
              <Icon name={SECTION_ICONS[section.kind]} className="size-5 text-(--color-primary-blue)" />
              <span className="min-w-0 flex-1 truncate">
                {i + 1}. {section.title || t(`exams.custom.kind.${section.kind}`)}
              </span>
              <span className="text-[13px] font-medium text-(--color-muted-text)">
                {t('exams.items', { count: section.questions.length })}
              </span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/exams/custom/$testId/take" params={{ testId }} className={PRIMARY_BUTTON}>
            <Icon name="play.fill" className="size-5" />
            {t('exams.custom.start')}
          </Link>
          {isMine && (
            <Link
              to="/exams/custom/$testId"
              params={{ testId }}
              className="rounded-xl px-3 py-2 text-[15px] font-bold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
            >
              {t('sharedTest.openYours')}
            </Link>
          )}
        </div>
        <p className="text-[13px] font-medium text-(--color-muted-text)">
          {isMine ? t('sharedTest.yours') : uid ? t('exams.custom.authorSees') : t('sharedTest.signInHint')}
        </p>
      </section>
    </ContentContainer>
  );
};
