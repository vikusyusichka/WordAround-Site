/* Per-page header: title + subtitle, with an optional right-aligned actions
   slot. Copy is passed in by each page (derived from the route via
   src/lib/navigation.ts). Replaces the in-content iOS HomeHeader.

   A detail screen also gets its "back" here: a round chevron on the title's
   line, left of it — not a separate row under the subtitle. */
import type { ReactNode } from 'react';

import { Icon } from '@/components/primitives/Icon';

export interface PageBack {
  /** Where it goes, named — read out by screen readers and shown on hover. */
  label: string;
  onClick: () => void;
  /** Only below `sm`, where there is no sidebar to go back with. */
  phoneOnly?: boolean;
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  back?: PageBack;
}

export const PageBackButton = ({ label, onClick, phoneOnly = false }: PageBack) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    className={`grid size-9 shrink-0 place-items-center rounded-full bg-(--color-surface)/[0.88] text-(--color-primary-blue-dark) shadow-[0_5px_10px_rgba(0,0,0,0.04)] transition-colors hover:bg-(--color-surface) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none lg:size-10 ${
      phoneOnly ? 'sm:hidden' : ''
    }`}
  >
    <Icon name="chevron.left" className="size-[15px]" weight="bold" />
  </button>
);

export const PageHeader = ({ title, subtitle, actions, back }: PageHeaderProps) => {
  return (
    /* Stacked on a phone, side by side once there is room. Sharing one line
       with the actions left the title of a busy screen — the note editor
       carries eight buttons — squeezed into a two-word column beside them. */
    <div className="mb-6 flex flex-col items-start gap-3 sm:flex-row sm:justify-between sm:gap-4 lg:mb-8">
      <div className="flex min-w-0 flex-col gap-1.5 sm:flex-1">
        <div className="flex min-w-0 items-center gap-3">
          {back && <PageBackButton {...back} />}
          <h1 className="min-w-0 text-[28px] font-bold break-words text-(--color-primary-blue-dark) lg:text-[34px]">
            {title}
          </h1>
        </div>
        {subtitle && (
          <p className="text-[15px] font-medium text-(--color-muted-text) lg:text-[17px]">
            {subtitle}
          </p>
        )}
      </div>
      {/* Allowed to shrink and wrap. With `shrink-0` a header carrying many
          buttons could not wrap them, so it overflowed and scrolled the whole
          page sideways on a phone. The capped share keeps a busy header
          wrapping its buttons onto a second line rather than squeezing the
          title into a narrow column beside them. */}
      {actions && (
        <div className="flex w-full min-w-0 shrink flex-wrap items-center gap-2 sm:w-auto sm:max-w-[62%] sm:justify-end">
          {actions}
        </div>
      )}
    </div>
  );
};
