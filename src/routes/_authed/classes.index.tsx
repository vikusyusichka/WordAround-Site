/* /classes — the classes I teach and the ones I'm in, making a new class, and
   joining one with a code. */
import { useState, type ReactNode } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Plus } from '@phosphor-icons/react';

import { ClassCard } from '@/components/classes/ClassCard';
import { ClassFormDialog } from '@/components/classes/ClassFormDialog';
import { JoinCodeForm } from '@/components/classes/JoinCodeForm';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { ContentContainer } from '@/components/shell/ContentContainer';
import { PageHeader } from '@/components/shell/PageHeader';
import { useCreateClass, useMemberCounts, useMyMemberships, useTeachingClasses } from '@/hooks/useClasses';
import { useSessionStore } from '@/stores/sessionStore';

export const Route = createFileRoute('/_authed/classes/')({
  component: ClassesPage,
});

function ClassesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const teaching = useTeachingClasses();
  const memberships = useMyMemberships();
  const counts = useMemberCounts((teaching.data ?? []).map((c) => c.id));
  const createClass = useCreateClass();
  const currentName = useSessionStore((s) => s.currentName);
  const [creating, setCreating] = useState(false);

  const isLoading = teaching.isLoading || memberships.isLoading;
  const isError = teaching.isError || memberships.isError;
  const taught = teaching.data ?? [];
  const joined = memberships.data ?? [];
  const isEmpty = !isLoading && !isError && taught.length === 0 && joined.length === 0;

  const studentsLine = (classId: string, code: string) => {
    const count = counts.get(classId);
    const codeText = t('classes.codeLine', { code });
    return count === undefined ? codeText : `${t('classes.students', { count })} · ${codeText}`;
  };

  return (
    <ContentContainer>
      <PageHeader
        title={t('classes.title')}
        subtitle={t('classes.subtitle')}
        actions={
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex h-11 items-center gap-2 rounded-2xl bg-linear-to-r from-(--color-auth-grad-from) to-(--color-auth-grad-to) px-4 text-[15px] font-semibold text-white shadow-[0_8px_14px_rgba(43,92,250,0.22)] transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <Plus size={18} weight="bold" />
            {t('classes.new')}
          </button>
        }
      />

      <div className="flex flex-col gap-8">
        {isLoading ? (
          <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
            {t('classes.loading')}
          </p>
        ) : isError ? (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
              {t('classes.loadError')}
            </p>
            <button
              type="button"
              onClick={() => {
                void teaching.refetch();
                void memberships.refetch();
              }}
              className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
            >
              {t('stats.retry')}
            </button>
          </div>
        ) : isEmpty ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-(--color-surface)/80 bg-(--color-surface)/70 px-6 py-12 text-center shadow-[0_6px_16px_rgba(0,0,0,0.04)]">
            <span className="text-[20px] font-bold text-(--color-primary-blue-dark)">{t('classes.emptyTitle')}</span>
            <span className="max-w-md text-[15px] font-medium text-(--color-text-secondary)">
              {t('classes.emptyBody')}
            </span>
          </div>
        ) : (
          <>
            {taught.length > 0 && (
              <ClassSection title={t('classes.teaching')}>
                {taught.map((c) => (
                  <ClassCard key={c.id} classId={c.id} name={c.name} detail={studentsLine(c.id, c.code)} />
                ))}
              </ClassSection>
            )}
            {joined.length > 0 && (
              <ClassSection title={t('classes.studying')}>
                {joined.map((m) => (
                  <ClassCard
                    key={m.classId}
                    classId={m.classId}
                    name={m.className || t('classes.untitled')}
                    detail={t('classes.teacherLine', { name: m.teacherName || t('classes.unnamedTeacher') })}
                  />
                ))}
              </ClassSection>
            )}
          </>
        )}

        <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
          <h2 className="mb-1 text-[18px] font-bold text-(--color-primary-blue-dark)">{t('classes.joinCode.title')}</h2>
          <p className="mb-4 text-[14px] font-medium text-(--color-text-secondary)">{t('classes.joinCode.body')}</p>
          <JoinCodeForm />
        </SurfaceCard>
      </div>

      {creating && (
        <ClassFormDialog
          title={t('classes.form.createTitle')}
          submitLabel={t('classes.form.create')}
          initialTeacherName={currentName ?? ''}
          isBusy={createClass.isPending}
          errorKey={createClass.isError ? 'classes.form.saveError' : null}
          onCancel={() => {
            setCreating(false);
            createClass.reset();
          }}
          onSubmit={(values) =>
            createClass.mutate(values, {
              onSuccess: (cls) => {
                setCreating(false);
                void navigate({ to: '/classes/$id', params: { id: cls.id } });
              },
            })
          }
        />
      )}
    </ContentContainer>
  );
}

const ClassSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-3">
    <h2 className="text-[18px] font-bold text-(--color-primary-blue-dark)">{title}</h2>
    <div className="grid gap-3 md:grid-cols-2">{children}</div>
  </section>
);
