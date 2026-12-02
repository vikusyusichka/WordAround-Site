import { useTranslation } from 'react-i18next';

import { splitMinutes } from '@/lib/exams/display';

/** "30 min", "1 h", "2 h 45 min" in the interface language. */
export const useDuration = () => {
  const { t } = useTranslation();
  return (total: number): string => {
    const { hours, minutes } = splitMinutes(total);
    if (hours === 0) return t('exams.duration.minutes', { m: minutes });
    return minutes === 0 ? t('exams.duration.hoursOnly', { h: hours }) : t('exams.duration.hours', { h: hours, m: minutes });
  };
};
