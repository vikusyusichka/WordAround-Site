/* Time in the app per day — one column per day, one colour.

   Thin columns (24px at most) grow from the baseline with a 4px rounded top;
   only the longest day carries its value, the rest show theirs on hover or
   keyboard focus (each column is a button the size of its whole slot, so an
   empty day can be pointed at too). The same numbers are in the day list
   below the chart, so nothing hides behind the tooltip.

   Tapping a column selects it, and the selected day — today until another is
   picked — is written out under the chart. On a phone the hover tooltip
   vanished as soon as the finger lifted and a 10 px column was hard to hit
   again (QA); a line of text stays put. The tooltip is for a mouse only. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatDayShort, formatDuration, formatWeekday } from '@/components/activity/activityFormat';
import type { DayTotal } from '@/lib/activity/summary';

/** Height the tallest column reaches, below room for its label. */
const PLOT_HEIGHT = 128;

const tickLabel = (day: string, locale: string, dense: boolean) =>
  dense
    ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(`${day}T12:00:00`))
    : formatWeekday(day, locale);

export const DayColumns = ({ perDay }: { perDay: DayTotal[] }) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const [active, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const shownIndex = selected ?? perDay.length - 1;
  const shown = perDay[shownIndex];
  const max = perDay.reduce((m, d) => Math.max(m, d.activeSec), 0);
  const peak = max > 0 ? perDay.findIndex((d) => d.activeSec === max) : -1;
  /* A month has no room for a label under every column: every fifth,
     counted back from today. */
  const dense = perDay.length > 10;
  const showTick = (i: number) => !dense || (perDay.length - 1 - i) % 5 === 0;

  return (
    <div>
      <div
        role="list"
        aria-label={t('stats.perDay.chartLabel')}
        className="flex items-end gap-[2px] border-b border-(--color-auth-field-border)"
        style={{ height: PLOT_HEIGHT + 24 }}
      >
        {perDay.map((d, i) => {
          const height = max > 0 ? Math.max(d.activeSec > 0 ? 2 : 0, Math.round((d.activeSec / max) * PLOT_HEIGHT)) : 0;
          const isActive = active === i;
          const isSelected = shownIndex === i;
          /* Keep the tooltip inside the chart at either end. */
          const align =
            i < perDay.length * 0.2 ? 'left-0' : i > perDay.length * 0.8 ? 'right-0' : 'left-1/2 -translate-x-1/2';
          return (
            <div key={d.day} role="listitem" className="relative flex h-full min-w-0 flex-1">
              <button
                type="button"
                aria-label={t('stats.perDay.columnLabel', {
                  day: formatDayShort(d.day, locale),
                  time: formatDuration(d.activeSec, t),
                  exercises: t('stats.exercisesCount', { count: d.exercises }),
                })}
                aria-pressed={isSelected}
                onClick={() => setSelected(i)}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setActive(i);
                }}
                onPointerLeave={() => setActive((v) => (v === i ? null : v))}
                onFocus={() => setActive(i)}
                onBlur={() => setActive((v) => (v === i ? null : v))}
                className="flex h-full w-full flex-col items-center justify-end rounded-t-md focus-visible:bg-(--color-home-nav-sel-bg) focus-visible:outline-none"
              >
                {i === peak && (
                  <span className="mb-1 text-[12px] font-semibold whitespace-nowrap text-(--color-text-secondary)">
                    {formatDuration(d.activeSec, t)}
                  </span>
                )}
                <span
                  aria-hidden
                  className="block w-full max-w-[24px] rounded-t-[4px] transition-opacity"
                  style={{
                    height,
                    background: 'var(--color-primary-blue)',
                    opacity: active !== null ? (isActive ? 1 : 0.55) : selected !== null && !isSelected ? 0.55 : 1,
                  }}
                />
              </button>
              {isActive && (
                <div
                  role="tooltip"
                  className={`pointer-events-none absolute top-0 z-10 flex -translate-y-full flex-col gap-0.5 rounded-xl bg-(--color-surface) px-3 py-2 whitespace-nowrap shadow-[0_8px_20px_rgba(20,24,40,0.14)] ${align}`}
                >
                  <span className="text-[15px] font-bold text-(--color-primary-blue-dark)">
                    {formatDuration(d.activeSec, t)}
                  </span>
                  <span className="text-[13px] font-medium text-(--color-text-secondary)">
                    {formatDayShort(d.day, locale)} · {t('stats.exercisesCount', { count: d.exercises })}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div aria-hidden className="mt-1.5 flex gap-[2px]">
        {perDay.map((d, i) => (
          <span
            key={d.day}
            className="min-w-0 flex-1 overflow-visible text-center text-[11px] font-medium whitespace-nowrap text-(--color-text-secondary)"
          >
            {showTick(i) ? tickLabel(d.day, locale, dense) : ''}
          </span>
        ))}
      </div>
      {shown && (
        <p aria-live="polite" className="mt-3 text-[14px] font-semibold text-(--color-primary-blue-dark)">
          {formatDayShort(shown.day, locale)} · {formatDuration(shown.activeSec, t)} ·{' '}
          <span className="font-medium text-(--color-text-secondary)">
            {t('stats.exercisesCount', { count: shown.exercises })}
          </span>
        </p>
      )}
    </div>
  );
};
