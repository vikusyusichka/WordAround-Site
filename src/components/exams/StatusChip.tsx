import { useTranslation } from 'react-i18next';

export type RowStatus = 'notStarted' | 'opened' | 'done';

const STYLE: Record<RowStatus, { color: string; icon: string }> = {
  notStarted: { color: 'var(--color-muted-text)', icon: '○' },
  opened: { color: 'var(--color-orange-accent)', icon: '◐' },
  done: { color: 'var(--color-accent-green-text)', icon: '✓' },
};

export const StatusChip = ({ status }: { status: RowStatus }) => {
  const { t } = useTranslation();
  const { color, icon } = STYLE[status];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold whitespace-nowrap"
      style={{ color, background: `color-mix(in srgb, ${color} 12%, transparent)` }}
    >
      <span aria-hidden>{icon}</span>
      {t(`exams.page.status.${status}`)}
    </span>
  );
};
