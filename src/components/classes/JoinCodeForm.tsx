/* Typing a class code instead of following the link: it leads to the same
   join screen (/join/<code>), which says what the teacher will see first. */
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { CLASS_CODE_LENGTH, isClassCode, normalizeClassCode } from '@/lib/classes/model';

export const JoinCodeForm = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [showError, setShowError] = useState(false);
  const code = normalizeClassCode(value);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!isClassCode(code)) {
          setShowError(true);
          return;
        }
        void navigate({ to: '/join/$code', params: { code } });
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor="class-code" className="text-[14px] font-semibold text-(--color-primary-blue-dark)">
        {t('classes.joinCode.label')}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="class-code"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setShowError(false);
          }}
          placeholder={t('classes.joinCode.placeholder')}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={CLASS_CODE_LENGTH + 4}
          aria-invalid={showError}
          aria-describedby={showError ? 'class-code-error' : undefined}
          className="h-12 w-[180px] rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-4 text-[17px] font-bold tracking-[0.18em] text-(--color-primary-blue-dark) uppercase outline-none placeholder:font-medium placeholder:tracking-normal placeholder:normal-case placeholder:text-(--color-text-secondary) focus-visible:border-(--color-home-brand)"
        />
        <button
          type="submit"
          className="h-12 rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[15px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {t('classes.joinCode.submit')}
        </button>
      </div>
      {showError && (
        <p id="class-code-error" role="alert" className="text-[14px] font-medium text-(--color-cs-red)">
          {t('classes.joinCode.invalid', { n: CLASS_CODE_LENGTH })}
        </p>
      )}
    </form>
  );
};
