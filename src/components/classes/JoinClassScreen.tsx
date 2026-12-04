/* The consent screen: before a student joins a class it says, in full, what
   the teacher will see and what they won't, and asks for the name the
   teacher will know them by. Nothing is shared until "Join class". */
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { UsersThree } from '@phosphor-icons/react';

import { ConsentDetails } from '@/components/classes/ConsentDetails';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { useJoinClass } from '@/hooks/useClasses';
import { PERSON_NAME_MAX, cleanName, type ClassInvite } from '@/lib/classes/model';
import { useSessionStore } from '@/stores/sessionStore';

export const JoinClassScreen = ({ invite }: { invite: ClassInvite }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const join = useJoinClass();
  const currentName = useSessionStore((s) => s.currentName);
  const [name, setName] = useState(currentName ?? '');
  const [showNameError, setShowNameError] = useState(false);
  const cleaned = cleanName(name, PERSON_NAME_MAX);
  const teacherName = invite.teacherName || t('classes.unnamedTeacher');

  return (
    <SurfaceCard as="section" className="mx-auto max-w-2xl px-5 py-6 lg:px-8 lg:py-8">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!cleaned) {
            setShowNameError(true);
            return;
          }
          join.mutate(
            { invite, name: cleaned },
            { onSuccess: () => void navigate({ to: '/classes/$id', params: { id: invite.classId }, replace: true }) },
          );
        }}
        className="flex flex-col gap-6"
      >
        <div className="flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-(--color-home-nav-sel-bg) text-(--color-primary-blue)">
            <UsersThree size={28} weight="bold" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="text-[24px] leading-tight font-bold break-words text-(--color-primary-blue-dark) lg:text-[28px]">
              {t('classes.join.heading', { name: invite.className || t('classes.untitled') })}
            </h1>
            <p className="text-[15px] font-semibold text-(--color-text-secondary)">
              {t('classes.teacherLine', { name: teacherName })}
            </p>
          </div>
        </div>

        <ConsentDetails teacherName={invite.teacherName} />

        <label className="flex flex-col gap-2">
          <span className="text-[14px] font-bold text-(--color-primary-blue-dark)">{t('classes.join.name')}</span>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setShowNameError(false);
            }}
            maxLength={PERSON_NAME_MAX}
            autoComplete="name"
            aria-invalid={showNameError}
            aria-describedby="join-name-hint"
            className="h-12 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 text-[15px] font-semibold text-(--color-primary-blue-dark) outline-none focus-visible:border-(--color-home-brand)"
          />
          <span
            id="join-name-hint"
            className={`text-[13px] font-medium ${showNameError ? 'text-(--color-cs-red)' : 'text-(--color-text-secondary)'}`}
          >
            {showNameError ? t('classes.join.nameRequired') : t('classes.join.nameHint', { name: teacherName })}
          </span>
        </label>

        {join.isError && (
          <p role="alert" className="text-[14px] font-medium text-(--color-cs-red)">
            {t('classes.join.error')}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => void navigate({ to: '/classes' })}
            disabled={join.isPending}
            className="h-12 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {t('classes.join.cancel')}
          </button>
          <button
            type="submit"
            disabled={join.isPending}
            className="h-12 rounded-2xl bg-(--color-primary-blue-solid) px-6 text-[15px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {join.isPending ? t('classes.join.joining') : t('classes.join.submit')}
          </button>
        </div>
      </form>
    </SurfaceCard>
  );
};
