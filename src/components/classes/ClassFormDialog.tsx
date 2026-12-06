/* Creating a class, or changing its name and the teacher's name in it. The
   teacher's name is asked for here rather than taken from the account: many
   accounts have none, and a teacher is often "Ms Kovalenko" to a class, not
   the name they signed up with. */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { CLASS_NAME_MAX, PERSON_NAME_MAX, cleanName } from '@/lib/classes/model';

interface ClassFormDialogProps {
  title: string;
  submitLabel: string;
  initialName?: string;
  initialTeacherName?: string;
  isBusy?: boolean;
  /** i18n key of the last failure, if any. */
  errorKey?: string | null;
  onSubmit: (values: { name: string; teacherName: string }) => void;
  onCancel: () => void;
}

const fieldClass =
  'h-12 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 text-[15px] font-semibold text-(--color-primary-blue-dark) outline-none placeholder:font-medium placeholder:text-(--color-text-secondary) focus-visible:border-(--color-home-brand)';

export const ClassFormDialog = ({
  title,
  submitLabel,
  initialName = '',
  initialTeacherName = '',
  isBusy = false,
  errorKey = null,
  onSubmit,
  onCancel,
}: ClassFormDialogProps) => {
  const { t } = useTranslation();
  const [name, setName] = useState(initialName);
  const [teacherName, setTeacherName] = useState(initialTeacherName);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.select();
  }, []);
  const dialogRef = useRef<HTMLFormElement>(null);
  useFocusTrap(dialogRef, true);
  useEscapeKey(true, () => {
    if (!isBusy) onCancel();
  }, 'document');

  const cleanClass = cleanName(name, CLASS_NAME_MAX);
  const cleanTeacher = cleanName(teacherName, PERSON_NAME_MAX);
  const canSave = cleanClass.length > 0 && cleanTeacher.length > 0 && !isBusy;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(20, 24, 40, 0.28)' }}
      onClick={() => {
        if (!isBusy) onCancel();
      }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="class-form-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) onSubmit({ name: cleanClass, teacherName: cleanTeacher });
        }}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[460px] flex-col gap-4 overflow-y-auto rounded-[26px] bg-(--color-surface) p-6 shadow-[0_24px_60px_rgba(20,24,40,0.18)]"
      >
        <h2 id="class-form-title" className="text-[19px] font-bold text-(--color-primary-blue-dark)">
          {title}
        </h2>

        <label className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-(--color-text-secondary)">{t('classes.form.name')}</span>
          <input
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('classes.form.namePlaceholder')}
            maxLength={CLASS_NAME_MAX}
            autoFocus
            required
            className={fieldClass}
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-(--color-text-secondary)">
            {t('classes.form.teacherName')}
          </span>
          <input
            value={teacherName}
            onChange={(e) => setTeacherName(e.target.value)}
            placeholder={t('classes.form.teacherNamePlaceholder')}
            maxLength={PERSON_NAME_MAX}
            autoComplete="name"
            required
            className={fieldClass}
          />
          <span className="text-[13px] font-medium text-(--color-text-secondary)">
            {t('classes.form.teacherNameHint')}
          </span>
        </label>

        {errorKey && (
          <p role="alert" className="text-[14px] font-medium text-(--color-cs-red)">
            {t(errorKey)}
          </p>
        )}

        <div className="mt-1 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="h-11 rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[15px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {isBusy ? t('classes.form.saving') : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
