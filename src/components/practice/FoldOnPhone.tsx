/* Optional settings that have good defaults: on a phone they start folded
   behind one row that says what is inside, so the setup screen is short and
   its start button near; from tablet width up they are simply shown (QA). */
import { useId, useState, type ReactNode } from 'react';

import { Icon } from '@/components/primitives/Icon';

interface FoldOnPhoneProps {
  /** What the folded row says, e.g. "Number and types of questions". */
  label: string;
  /** Spacing between the folded items; a short stack by default. */
  gapClassName?: string;
  children: ReactNode;
}

export const FoldOnPhone = ({ label, gapClassName = 'gap-2', children }: FoldOnPhoneProps) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl text-left text-[14px] font-semibold text-(--color-primary-blue) md:hidden"
      >
        {label}
        <Icon name="chevron.down" className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id} className={`flex flex-col ${gapClassName} ${open ? '' : 'max-md:hidden'}`}>
        {children}
      </div>
    </>
  );
};
