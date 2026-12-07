/* A date field in the site's own look, in place of the browser's calendar
   (which follows the operating system and ignores the theme). The field shows
   the date in the interface language; the calendar opens under it with the
   month, round day buttons, and Clear / Today.

   The value is an ISO "YYYY-MM-DD" string ('' = none), like <input
   type="date">, so callers store it unchanged.

   Keyboard: arrows move a day / a week, Page Up / Page Down a month, Enter
   picks, Escape closes.

   `min`: days before it are shown but cannot be picked — a due date in the
   past used to be pickable and only refused after pressing Assign (QA). */
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { addDays, addMonths, firstDayOfWeek, monthGrid, parseIso, todayIso } from '@/lib/calendar';

interface DatePickerProps {
  value: string;
  onChange: (iso: string) => void;
  /** Accessible name when no visible <label> points at the field. */
  label?: string;
  id?: string;
  /** Earliest day that can be picked, ISO; none when absent. */
  min?: string;
}

const NAV_BUTTON =
  'grid size-9 place-items-center rounded-full text-(--color-primary-blue) transition-colors hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none';

const capitalise = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

export const DatePicker = ({ value, onChange, label, id, min }: DatePickerProps) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const today = todayIso();
  const selected = parseIso(value) ? value : '';
  const [open, setOpen] = useState(false);
  /* The day keyboard focus sits on; its month is the month shown. */
  const [focused, setFocused] = useState(selected || today);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  const dialogId = useId();

  const shown = parseIso(focused) ?? parseIso(today)!;
  const firstDay = firstDayOfWeek(lang);
  const days = monthGrid(shown.year, shown.monthIndex, firstDay);

  const monthLabel = capitalise(
    new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric' }).format(new Date(shown.year, shown.monthIndex, 1)),
  );
  /* 1 Jan 2023 was a Sunday: day d of that week is weekday d. */
  const weekdays = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(2023, 0, 1 + ((firstDay + i) % 7));
    return {
      short: new Intl.DateTimeFormat(lang, { weekday: 'short' }).format(date),
      long: new Intl.DateTimeFormat(lang, { weekday: 'long' }).format(date),
    };
  });
  const display = (iso: string) => {
    const p = parseIso(iso);
    return p
      ? new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(
          new Date(p.year, p.monthIndex, p.day),
        )
      : '';
  };

  const openPicker = () => {
    setFocused(selected || today);
    moveFocus.current = true;
    setOpen(true);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };
  const tooEarly = (iso: string) => !!min && iso !== '' && iso < min;
  const pick = (iso: string) => {
    if (tooEarly(iso)) return;
    onChange(iso);
    close(true);
  };

  /* Clicking anywhere outside closes it. */
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  /* After a key moves the focused day, put the browser focus on it. */
  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${focused}"]`)?.focus();
  }, [open, focused]);

  const go = (iso: string) => {
    moveFocus.current = true;
    setFocused(iso);
  };

  const onGridKey = (event: React.KeyboardEvent) => {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      PageUp: () => addMonths(focused, -1),
      PageDown: () => addMonths(focused, 1),
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      go(move());
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-label={label ? `${label}${selected ? `: ${display(selected)}` : ''}` : undefined}
        onClick={() => (open ? close(false) : openPicker())}
        className={`flex w-full items-center justify-between gap-3 rounded-2xl border-[1.5px] bg-(--color-surface) px-4 py-3 text-left text-[15px] font-medium outline-none transition-colors hover:border-(--color-primary-blue) focus-visible:border-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-primary-blue)/15 ${
          open ? 'border-(--color-primary-blue)' : 'border-(--color-primary-blue)/45'
        }`}
      >
        <span className={selected ? 'text-(--color-primary-blue-dark)' : 'text-(--color-muted-text)'}>
          {selected ? display(selected) : t('common.datePicker.choose')}
        </span>
        <Icon name="calendar" className="size-5 shrink-0 text-(--color-primary-blue)" />
      </button>

      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-modal="false"
          aria-label={monthLabel}
          className="absolute top-full left-0 z-40 mt-2 w-[320px] max-w-[calc(100vw-2rem)] rounded-[24px] border border-(--color-surface-border) bg-(--color-surface) p-4 shadow-[0_16px_32px_rgba(0,0,0,0.12)]"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              className={NAV_BUTTON}
              aria-label={t('common.datePicker.previousMonth')}
              onClick={() => setFocused(addMonths(focused, -1))}
            >
              <Icon name="chevron.left" className="size-4" />
            </button>
            <span aria-live="polite" className="text-[16px] font-bold text-(--color-primary-blue-dark)">
              {monthLabel}
            </span>
            <button
              type="button"
              className={NAV_BUTTON}
              aria-label={t('common.datePicker.nextMonth')}
              onClick={() => setFocused(addMonths(focused, 1))}
            >
              <Icon name="chevron.right" className="size-4" />
            </button>
          </div>

          <div ref={gridRef} role="grid" aria-label={monthLabel} onKeyDown={onGridKey} className="flex flex-col gap-1">
            <div role="row" className="grid grid-cols-7">
              {weekdays.map((w) => (
                <span
                  key={w.long}
                  role="columnheader"
                  aria-label={w.long}
                  className="grid h-8 place-items-center text-[12px] font-bold text-(--color-muted-text)"
                >
                  {capitalise(w.short).replace(/\.$/, '')}
                </span>
              ))}
            </div>
            {Array.from({ length: 6 }, (_, week) => (
              <div key={week} role="row" className="grid grid-cols-7 justify-items-center">
                {days.slice(week * 7, week * 7 + 7).map((d) => {
                  const isSelected = d.iso === selected;
                  const isToday = d.iso === today;
                  const isDisabled = tooEarly(d.iso);
                  return (
                    <span key={d.iso} role="gridcell" aria-selected={isSelected}>
                      <button
                        type="button"
                        data-iso={d.iso}
                        tabIndex={d.iso === focused ? 0 : -1}
                        aria-label={display(d.iso)}
                        aria-current={isToday ? 'date' : undefined}
                        aria-disabled={isDisabled || undefined}
                        onClick={() => pick(d.iso)}
                        onFocus={() => setFocused(d.iso)}
                        className={`grid size-10 place-items-center rounded-full text-[14px] font-semibold tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none ${
                          isDisabled
                            ? 'cursor-not-allowed text-(--color-muted-text) line-through opacity-35'
                            : isSelected
                            ? 'bg-(--color-primary-blue-solid) text-white shadow-[0_4px_12px_var(--shadow-color-fc)]'
                            : isToday
                              ? 'text-(--color-primary-blue) ring-1 ring-(--color-primary-blue) ring-inset hover:bg-(--color-hover-wash)'
                              : d.inMonth
                                ? 'text-(--color-primary-blue-dark) hover:bg-(--color-hover-wash)'
                                : 'text-(--color-muted-text) opacity-50 hover:bg-(--color-hover-wash)'
                        }`}
                      >
                        {d.day}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-(--color-surface-border) pt-3">
            <button
              type="button"
              onClick={() => pick('')}
              disabled={!selected}
              className="rounded-full px-3 py-1.5 text-[14px] font-bold text-(--color-muted-text) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
            >
              {t('common.datePicker.clear')}
            </button>
            <button
              type="button"
              onClick={() => pick(today)}
              className="rounded-full bg-(--color-hover-wash) px-4 py-1.5 text-[14px] font-bold text-(--color-primary-blue) transition-colors hover:brightness-95 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
            >
              {t('common.datePicker.today')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
