/* A learner's activity for a period: totals, time per day and per area, the
   sets practised, and every exercise with its result. The learner sees it as
   "My stats"; a teacher will see exactly the same for a student in their
   class, which is why it takes a uid. */
import type { ComponentType, ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  Cards,
  ChatsCircle,
  DotsThreeOutline,
  GraduationCap,
  Headphones,
  Notebook,
  PencilSimpleLine,
  type IconProps,
} from '@phosphor-icons/react';

import {
  exerciseKindLabel,
  exerciseResult,
  formatClock,
  formatDayLong,
  formatDuration,
} from '@/components/activity/activityFormat';
import { DayColumns } from '@/components/activity/DayColumns';
import { OptionPillGroup } from '@/components/practice/OptionPill';
import { SurfaceCard } from '@/components/primitives/SurfaceCard';
import { useActivityPeriod } from '@/hooks/useActivity';
import { AREA_FOR_KIND, SET_KINDS, type ActivityArea, type ActivityEvent } from '@/lib/activity/model';
import {
  ACTIVITY_RANGES,
  eventsByDay,
  rangeBounds,
  summarizeActivity,
  type ActivityRange,
  type SetPractice,
} from '@/lib/activity/summary';

const AREA_ICONS: Record<ActivityArea, ComponentType<IconProps>> = {
  cards: Cards,
  speaking: ChatsCircle,
  listening: Headphones,
  reading: BookOpen,
  writing: PencilSimpleLine,
  grammar: Notebook,
  exams: GraduationCap,
  other: DotsThreeOutline,
};

interface ActivityReportProps {
  uid: string;
  range: ActivityRange;
  onRangeChange: (range: ActivityRange) => void;
  /** Sets open from the list — only where they can be opened (the learner's
      own view). */
  linkSets?: boolean;
  /** Wording for someone else's stats — a teacher's view of a student. */
  copy?: { loading?: string; loadError?: string; empty?: string };
}

export const ActivityReport = ({ uid, range, onRangeChange, linkSets = false, copy }: ActivityReportProps) => {
  const { t } = useTranslation();
  /* Recomputed per render: the period follows the clock past midnight. */
  const bounds = rangeBounds(range);
  const period = useActivityPeriod(uid, bounds);

  const summary =
    period.days && period.events ? summarizeActivity(bounds.days, period.days, period.events) : null;

  return (
    <div className="flex flex-col gap-6">
      <OptionPillGroup<ActivityRange>
        options={ACTIVITY_RANGES.map((id) => ({ id, label: t(`stats.ranges.${id}`) }))}
        value={range}
        onChange={onRangeChange}
      />

      <div aria-live="polite" aria-busy={period.isFetching}>
        {period.isError && !summary ? (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-[15px] font-medium text-(--color-cs-red)">
              {copy?.loadError ?? t('stats.loadError')}
            </p>
            <button
              type="button"
              onClick={period.refetch}
              className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-primary-blue) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
            >
              {t('stats.retry')}
            </button>
          </div>
        ) : !summary ? (
          <p role="status" className="text-[15px] font-medium text-(--color-text-secondary)">
            {copy?.loading ?? t('stats.loading')}
          </p>
        ) : (
          /* A refetch keeps the last numbers on screen, dimmed. */
          <div className={`flex flex-col gap-6 transition-opacity ${period.isFetching ? 'opacity-70' : ''}`}>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label={t('stats.tiles.time')} value={formatDuration(summary.activeSec, t)} />
              <StatTile label={t('stats.tiles.exercises')} value={String(summary.exercises)} />
              <StatTile
                label={t('stats.tiles.average')}
                value={summary.averagePercent === null ? '—' : `${summary.averagePercent}%`}
              />
              {range === 'today' ? (
                <StatTile label={t('stats.tiles.words')} value={String(summary.words)} />
              ) : (
                <StatTile
                  label={t('stats.tiles.activeDays')}
                  value={t('stats.tiles.activeDaysValue', { n: summary.activeDays, total: bounds.days.length })}
                />
              )}
            </div>

            {range !== 'today' && (
              <Card title={t('stats.perDay.title')}>
                <DayColumns perDay={summary.perDay} />
              </Card>
            )}

            <Card title={t('stats.areas.title')}>
              {summary.areas.length === 0 ? (
                <p className="text-[15px] font-medium text-(--color-text-secondary)">{t('stats.areas.empty')}</p>
              ) : (
                <AreaBars areas={summary.areas} />
              )}
            </Card>

            {summary.sets.length > 0 && (
              <Card title={t('stats.sets.title')}>
                <ul className="flex flex-col">
                  {summary.sets.map((s, i) => (
                    <SetRow key={s.refId} practice={s} first={i === 0} link={linkSets} />
                  ))}
                </ul>
              </Card>
            )}

            <Card title={t('stats.list.title')}>
              {summary.exercises === 0 && summary.activeSec === 0 ? (
                <p className="text-[15px] font-medium text-(--color-text-secondary)">{copy?.empty ?? t('stats.empty')}</p>
              ) : (
                <ExerciseList summaryDays={summary.perDay} events={period.events ?? []} />
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};

// MARK: - Pieces

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <SurfaceCard as="section" className="px-5 py-5 lg:px-6">
    <h2 className="mb-4 text-[18px] font-bold text-(--color-primary-blue-dark)">{title}</h2>
    {children}
  </SurfaceCard>
);

const StatTile = ({ label, value }: { label: string; value: string }) => (
  <SurfaceCard className="px-4 py-4">
    <div className="flex flex-col gap-1">
      <span className="text-[13px] font-semibold text-(--color-text-secondary)">{label}</span>
      <span className="text-[26px] leading-tight font-bold text-(--color-primary-blue-dark)">{value}</span>
    </div>
  </SurfaceCard>
);

/* Time per area: one bar each, longest first, the value at the tip. */
const AreaBars = ({ areas }: { areas: { area: ActivityArea; seconds: number }[] }) => {
  const { t } = useTranslation();
  const max = areas[0]?.seconds ?? 0;
  return (
    <ul className="flex flex-col gap-3">
      {areas.map(({ area, seconds }) => {
        const Icon = AREA_ICONS[area];
        return (
          <li key={area} className="flex items-center gap-3">
            <span className="flex w-[132px] shrink-0 items-center gap-2 text-[14px] font-semibold text-(--color-primary-blue-dark) sm:w-[170px]">
              <Icon size={18} weight="bold" aria-hidden className="shrink-0 text-(--color-text-secondary)" />
              <span className="truncate">{t(`activity.areas.${area}`)}</span>
            </span>
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span
                aria-hidden
                className="block h-3 rounded-r-[4px]"
                style={{
                  width: `${max > 0 ? Math.max(2, (seconds / max) * 100) : 0}%`,
                  background: 'var(--color-primary-blue)',
                }}
              />
              <span className="shrink-0 text-[13px] font-semibold whitespace-nowrap text-(--color-text-secondary)">
                {formatDuration(seconds, t)}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
};

const SetRow = ({ practice: s, first, link }: { practice: SetPractice; first: boolean; link: boolean }) => {
  const { t } = useTranslation();
  const ways = SET_KINDS.flatMap((kind) =>
    s.byKind[kind] ? [`${t(`activity.kinds.${kind}`)} ${s.byKind[kind]}`] : [],
  ).join(' · ');
  const title = s.title || t('stats.sets.untitled');
  return (
    <li
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 ${first ? '' : 'border-t border-(--color-auth-field-border)'}`}
    >
      <span className="flex min-w-0 flex-col">
        {link ? (
          <Link
            to="/sets/$id"
            params={{ id: s.refId }}
            className="truncate text-[15px] font-bold text-(--color-primary-blue-dark) hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {title}
          </Link>
        ) : (
          <span className="truncate text-[15px] font-bold text-(--color-primary-blue-dark)">{title}</span>
        )}
        <span className="text-[13px] font-medium text-(--color-text-secondary)">{ways}</span>
      </span>
      <span className="flex items-center gap-2">
        {s.bestTestPercent !== null && (
          <span className="rounded-full bg-(--color-home-nav-sel-bg) px-2.5 py-1 text-[13px] font-semibold text-(--color-primary-blue-dark)">
            {t('stats.sets.bestTest', { percent: s.bestTestPercent })}
          </span>
        )}
        <span className="text-[14px] font-bold text-(--color-primary-blue-dark)">
          {t('stats.sets.times', { count: s.count })}
        </span>
      </span>
    </li>
  );
};

const ExerciseList = ({
  summaryDays,
  events,
}: {
  summaryDays: Parameters<typeof eventsByDay>[0];
  events: ActivityEvent[];
}) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  return (
    <div className="flex flex-col gap-5">
      {eventsByDay(summaryDays, events).map(({ day, events: dayEvents }) => (
        <section key={day.day} className="flex flex-col gap-2">
          <h3 className="flex flex-wrap items-baseline gap-x-2 text-[14px] font-bold text-(--color-primary-blue-dark)">
            <span className="first-letter:uppercase">{formatDayLong(day.day, locale)}</span>
            <span className="font-medium text-(--color-text-secondary)">
              {t('stats.list.dayLine', {
                time: formatDuration(day.activeSec, t),
                exercises: t('stats.exercisesCount', { count: day.exercises }),
              })}
            </span>
          </h3>
          {dayEvents.length > 0 && (
            <ul className="flex flex-col gap-2">
              {dayEvents.map((e) => (
                <ExerciseRow key={e.id} event={e} locale={locale} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
};

const ExerciseRow = ({ event: e, locale }: { event: ActivityEvent; locale: string }) => {
  const { t } = useTranslation();
  const Icon = AREA_ICONS[AREA_FOR_KIND[e.kind]];
  const kind = exerciseKindLabel(e, t);
  const result = exerciseResult(e, t);
  const meta = [e.title ? kind : null, formatClock(e.startedAt, locale), e.durationSec > 0 ? formatDuration(e.durationSec, t) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-(--color-surface) px-3.5 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-(--color-home-nav-sel-bg) text-(--color-primary-blue)">
        <Icon size={20} weight="bold" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-bold text-(--color-primary-blue-dark)">{e.title ?? kind}</span>
        <span className="truncate text-[13px] font-medium text-(--color-text-secondary)">{meta}</span>
      </span>
      {result && (
        <span className="shrink-0 text-right text-[14px] font-bold text-(--color-primary-blue-dark)">{result}</span>
      )}
    </li>
  );
};
