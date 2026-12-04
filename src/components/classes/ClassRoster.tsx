/* The teacher's list of the students in a class, with a way to remove one.
   Only the teacher ever sees it: students in a class don't see each other. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UserMinus } from '@phosphor-icons/react';

import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { ConfirmDialog } from '@/components/shell/ConfirmDialog';
import { sortMembers, type ClassMember } from '@/lib/classes/model';

interface ClassRosterProps {
  members: ClassMember[] | undefined;
  isError: boolean;
  onRetry: () => void;
  removingUid: string | null;
  removeFailed: boolean;
  onRemove: (member: ClassMember) => void;
}

export const ClassRoster = ({ members, isError, onRetry, removingUid, removeFailed, onRemove }: ClassRosterProps) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const [pending, setPending] = useState<ClassMember | null>(null);
  const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const nameOf = (m: ClassMember) => m.name || t('classes.roster.unnamed');

  return (
    <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
      <h2 className="mb-4 text-[18px] font-bold text-(--color-primary-blue-dark)">
        {members ? t('classes.roster.titleCount', { count: members.length }) : t('classes.roster.title')}
      </h2>

      {isError && !members ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
            {t('classes.roster.loadError')}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {t('stats.retry')}
          </button>
        </div>
      ) : !members ? (
        <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
          {t('classes.loading')}
        </p>
      ) : members.length === 0 ? (
        <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('classes.roster.empty')}</p>
      ) : (
        <ul className="flex flex-col">
          {sortMembers(members, locale).map((m, i) => (
            <li
              key={m.uid}
              className={`flex items-center gap-3 py-3 ${i === 0 ? '' : 'border-t border-(--color-auth-field-border)'}`}
            >
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-full bg-(--color-home-nav-sel-bg) text-[15px] font-bold text-(--color-primary-blue)"
              >
                {(m.name.trim()[0] ?? '?').toLocaleUpperCase(locale)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-bold text-(--color-primary-blue-dark)">{nameOf(m)}</span>
                <span className="text-[13px] font-medium text-(--color-text-secondary)">
                  {t('classes.roster.joined', { date: dateFormat.format(m.joinedAt) })}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setPending(m)}
                disabled={removingUid !== null}
                aria-label={t('classes.roster.removeNamed', { name: nameOf(m) })}
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[14px] font-semibold text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) hover:text-(--color-cs-red) disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
              >
                <UserMinus size={18} weight="bold" aria-hidden />
                <span className="hidden sm:inline">
                  {removingUid === m.uid ? t('classes.roster.removing') : t('classes.roster.remove')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {removeFailed && (
        <p role="alert" className="mt-3 text-[14px] font-medium text-(--color-cs-red)">
          {t('classes.roster.removeError')}
        </p>
      )}

      {pending && (
        <ConfirmDialog
          title={t('classes.roster.removeTitle', { name: nameOf(pending) })}
          body={t('classes.roster.removeBody')}
          confirmLabel={t('classes.roster.remove')}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            onRemove(pending);
            setPending(null);
          }}
        />
      )}
    </SurfaceCard>
  );
};
