/* /join/<code> — a class invite. Signed out, the visitor is sent to sign in
   and comes back here (see returnTo.ts). The code can also be typed on the
   Classes page, which leads here too. */
import type { ReactNode } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { JoinClassScreen } from '@/components/classes/JoinClassScreen';
import { JoinCodeForm } from '@/components/classes/JoinCodeForm';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { useClassInvite, useMyMemberships } from '@/hooks/useClasses';
import { useUid } from '@/hooks/useUid';
import { isClassCode, normalizeClassCode } from '@/lib/classes/model';

export const Route = createFileRoute('/_authed/join/$code')({
  component: JoinPage,
});

function JoinPage() {
  const { t } = useTranslation();
  const { code: raw } = Route.useParams();
  const uid = useUid();
  const code = normalizeClassCode(raw);
  const valid = isClassCode(code);
  const invite = useClassInvite(code, valid);
  const memberships = useMyMemberships();

  let content;
  if (!valid || invite.data === null) {
    content = (
      <Notice title={t('classes.join.notFoundTitle')} body={t('classes.join.notFoundBody')}>
        <JoinCodeForm />
      </Notice>
    );
  } else if (invite.isLoading || memberships.isLoading) {
    content = (
      <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
        {t('classes.join.loading')}
      </p>
    );
  } else if (invite.isError || memberships.isError || !invite.data) {
    content = (
      <Notice title={t('classes.join.pageTitle')} body={t('classes.join.loadError')}>
        <button
          type="button"
          onClick={() => {
            void invite.refetch();
            void memberships.refetch();
          }}
          className="h-11 w-fit rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          {t('stats.retry')}
        </button>
      </Notice>
    );
  } else if (invite.data.ownerId === uid) {
    content = (
      <Notice title={t('classes.join.ownTitle')} body={t('classes.join.ownBody')}>
        <OpenClass classId={invite.data.classId} />
      </Notice>
    );
  } else if (memberships.data?.some((m) => m.classId === invite.data?.classId)) {
    content = (
      <Notice
        title={t('classes.join.alreadyTitle')}
        body={t('classes.join.alreadyBody', { name: invite.data.className })}
      >
        <OpenClass classId={invite.data.classId} />
      </Notice>
    );
  } else {
    content = <JoinClassScreen invite={invite.data} />;
  }

  return <ContentContainer>{content}</ContentContainer>;
}

const Notice = ({ title, body, children }: { title: string; body: string; children: ReactNode }) => (
  <SurfaceCard as="section" className="mx-auto max-w-2xl px-5 py-6 lg:px-8">
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-bold text-(--color-primary-blue-dark)">{title}</h1>
      <p className="text-[15px] font-medium text-(--color-text-secondary)">{body}</p>
      {children}
    </div>
  </SurfaceCard>
);

const OpenClass = ({ classId }: { classId: string }) => {
  const { t } = useTranslation();
  return (
    <Link
      to="/classes/$id"
      params={{ id: classId }}
      className="flex h-11 w-fit items-center rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[15px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      {t('classes.join.open')}
    </Link>
  );
};
