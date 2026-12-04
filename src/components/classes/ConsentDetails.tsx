/* What a teacher sees of a student, and what they don't: shown before a
   student joins a class, and again on the class's page once they are in it,
   so the answer never has to be looked for. */
import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle, EyeSlash, Info, type IconProps } from '@phosphor-icons/react';

interface ConsentDetailsProps {
  teacherName: string;
  /** Already in the class: "sees" rather than "will see". */
  joined?: boolean;
}

const Item = ({ Icon, tone, text }: { Icon: ComponentType<IconProps>; tone: string; text: string }) => (
  <li className="flex items-start gap-2.5 text-[15px] leading-snug font-medium text-(--color-primary-blue-dark)">
    <Icon size={20} weight="fill" aria-hidden className={`mt-px shrink-0 ${tone}`} />
    <span>{text}</span>
  </li>
);

export const ConsentDetails = ({ teacherName, joined = false }: ConsentDetailsProps) => {
  const { t } = useTranslation();
  const name = teacherName || t('classes.unnamedTeacher');
  const heading = 'mb-2.5 text-[15px] font-bold text-(--color-primary-blue-dark)';

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className={heading}>
          {t(joined ? 'classes.consent.sees' : 'classes.consent.willSee', { name })}
        </h3>
        <ul className="flex flex-col gap-2">
          <Item Icon={CheckCircle} tone="text-(--color-primary-blue)" text={t('classes.consent.time')} />
          <Item Icon={CheckCircle} tone="text-(--color-primary-blue)" text={t('classes.consent.exercises')} />
          <Item Icon={CheckCircle} tone="text-(--color-primary-blue)" text={t('classes.consent.sets')} />
        </ul>
      </div>
      <div>
        <h3 className={heading}>
          {t(joined ? 'classes.consent.doesntSee' : 'classes.consent.wontSee', { name })}
        </h3>
        <ul className="flex flex-col gap-2">
          <Item Icon={EyeSlash} tone="text-(--color-text-secondary)" text={t('classes.consent.content')} />
          <Item Icon={EyeSlash} tone="text-(--color-text-secondary)" text={t('classes.consent.iphone')} />
        </ul>
      </div>
      <ul className="flex flex-col gap-2">
        <Item Icon={Info} tone="text-(--color-text-secondary)" text={t('classes.consent.classmates')} />
        <Item Icon={Info} tone="text-(--color-text-secondary)" text={t('classes.consent.leave', { name })} />
      </ul>
    </div>
  );
};
