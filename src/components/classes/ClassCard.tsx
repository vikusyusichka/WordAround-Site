/* One class in a list: its name and a line about it. The whole card opens it. */
import { Link } from '@tanstack/react-router';
import { CaretRight, UsersThree } from '@phosphor-icons/react';

import { SurfaceCard } from '@/components/primitives/SurfaceCard';

interface ClassCardProps {
  classId: string;
  name: string;
  detail: string;
}

export const ClassCard = ({ classId, name, detail }: ClassCardProps) => (
  <Link
    to="/classes/$id"
    params={{ id: classId }}
    className="group block rounded-[22px] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
  >
    <SurfaceCard className="px-4 py-4 transition-transform group-hover:-translate-y-0.5">
      <div className="flex items-center gap-3.5">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-(--color-home-nav-sel-bg) text-(--color-primary-blue)">
          <UsersThree size={24} weight="bold" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[16px] font-bold text-(--color-primary-blue-dark)">{name}</span>
          <span className="truncate text-[13px] font-medium text-(--color-text-secondary)">{detail}</span>
        </span>
        <CaretRight size={18} weight="bold" aria-hidden className="shrink-0 text-(--color-text-secondary)" />
      </div>
    </SurfaceCard>
  </Link>
);
