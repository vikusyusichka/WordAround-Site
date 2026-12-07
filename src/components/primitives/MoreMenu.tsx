/* A "⋯" button that opens a short list of less-used actions — edit, delete,
   and the like — so a phone row or header keeps room for what matters and a
   destructive action is one deliberate step away instead of a stray tap.

   Closes on choosing an item, on Escape (focus back on the button) and on a
   tap anywhere else. Arrow keys move between items. */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { DotsThreeVertical, type IconProps } from '@phosphor-icons/react';

import { useEscapeKey } from '@/hooks/useEscapeKey';

export interface MoreMenuItem {
  label: string;
  icon?: ComponentType<IconProps>;
  onSelect: () => void;
  /** Red, for deleting. */
  destructive?: boolean;
}

interface MoreMenuProps {
  /** What the button says to a screen reader, e.g. "More actions for gato". */
  label: string;
  items: MoreMenuItem[];
  /** Colour of the dots (a set's theme colour, say). */
  color?: string;
  className?: string;
  /** A visible button instead of the dots ("+ Add"), with its own classes. */
  trigger?: { content: ReactNode; className: string };
  /** Which edge the list lines up with; the button's side of the screen.
      `start`: left on a phone, where page actions sit left, right from `sm`. */
  align?: 'left' | 'right' | 'start';
}

export const MoreMenu = ({
  label,
  items,
  color,
  className = '',
  trigger,
  align = 'right',
}: MoreMenuProps) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };

  useEscapeKey(open, () => close(true));

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const onListKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'ArrowDown' ? at + 1 : at - 1;
    buttons[(next + buttons.length) % buttons.length]?.focus();
  };

  /* Nothing to offer (yet): no button that opens an empty list. */
  if (items.length === 0) return null;

  return (
    <div ref={rootRef} className={`relative shrink-0 ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={trigger ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={
          trigger?.className ??
          'grid size-11 place-items-center rounded-full text-(--color-text-secondary) hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none'
        }
        style={color ? { color } : undefined}
      >
        {trigger?.content ?? <DotsThreeVertical size={20} weight="bold" />}
      </button>

      {open && (
        <div
          ref={listRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onListKey}
          className={`absolute top-full ${align === 'right' ? 'right-0' : align === 'left' ? 'left-0' : 'left-0 sm:right-0 sm:left-auto'} z-40 mt-1 flex min-w-[180px] flex-col rounded-2xl border border-(--color-surface-border) bg-(--color-surface) p-1.5 shadow-[0_12px_28px_rgba(20,24,40,0.16)]`}
        >
          {items.map(({ label: itemLabel, icon: ItemIcon, onSelect, destructive }) => (
            <button
              key={itemLabel}
              type="button"
              role="menuitem"
              onClick={() => {
                close(false);
                onSelect();
              }}
              className={`flex h-11 items-center gap-2.5 rounded-xl px-3 text-left text-[15px] font-semibold focus-visible:outline-none ${
                destructive
                  ? 'text-(--color-cs-red) hover:bg-(--color-cs-soft-red) focus-visible:bg-(--color-cs-soft-red)'
                  : 'text-(--color-primary-blue-dark) hover:bg-(--color-hover-wash) focus-visible:bg-(--color-hover-wash)'
              }`}
            >
              {ItemIcon && <ItemIcon size={18} weight="bold" aria-hidden />}
              {itemLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
