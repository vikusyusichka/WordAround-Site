/* The top of Home: three tiles out to what isn't practice — Discover, My stats,
   Classes. They live here instead of in the sidebar.

   On a phone the three sit side by side as icon + label; from `md` each says in
   a line what it is for. Same card ground and lift as the other Home cards. */
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { HOME_SHORTCUTS } from '@/lib/navigation';

export const HomeShortcuts = () => {
  const { t } = useTranslation();

  return (
    <ul className="grid grid-cols-3 gap-3 lg:gap-5">
      {HOME_SHORTCUTS.map((s) => (
        <li key={s.id} className="flex">
          <Link
            to={s.to}
            className="flex w-full flex-col items-center gap-2 rounded-[22px] border border-(--color-surface-border) bg-(--color-surface-card) px-2 py-4 text-center shadow-[0_6px_10px_var(--shadow-color-card)] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none active:scale-[0.99] sm:flex-row sm:gap-3 sm:px-4 sm:text-left md:items-start md:rounded-[30px] md:p-5"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-(--color-home-nav-sel-bg) text-(--color-home-brand)">
              <Icon name={s.icon} className="size-6" />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[14px] leading-tight font-bold text-(--color-primary-blue-dark) sm:text-[16px] md:text-[17px]">
                {t(s.labelKey)}
              </span>
              <span className="hidden text-[13px] leading-snug font-medium text-(--color-text-secondary) md:block">
                {t(s.descriptionKey)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
};
