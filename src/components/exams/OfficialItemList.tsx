/* General view, one skill: every official practice item for it as a numbered
   list — full tests first, then sample tasks by question type. Continue opens
   the item on the official site (new tab) and marks it Opened; each row can
   be marked done, or have its result entered right there. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { useItemStatuses, useSetItemStatus } from '@/hooks/useExams';
import { statusAfterOpen, type ItemStatus } from '@/lib/exams/examStorage';
import {
  catalogCheckedAt,
  primaryLink,
  sourcesForExam,
  type OfficialLink,
  type OfficialTest,
} from '@/lib/exams/officialTests';
import { itemStatus } from '@/lib/exams/overview';
import type { ExamSpec, ExamVariant } from '@/lib/exams/types';

import { ScoreEntryCard } from './ScoreEntryCard';
import { StatusChip } from './StatusChip';
import { CARD } from './ui';

const linkLabelKey = (kind: OfficialLink['kind']): string => `exams.official.link.${kind}`;

const SMALL_BUTTON =
  'inline-flex h-9 items-center gap-1.5 rounded-full border border-(--color-surface-border) px-3.5 text-[13px] font-bold text-(--color-primary-blue-dark) transition-colors hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none';

interface OfficialItemListProps {
  exam: ExamSpec;
  variant: ExamVariant;
  items: OfficialTest[];
}

export const OfficialItemList = ({ exam, variant, items }: OfficialItemListProps) => {
  const { t, i18n } = useTranslation();
  const statuses = useItemStatuses(exam.id);
  const setStatus = useSetItemStatus();
  const [entryFor, setEntryFor] = useState<string | null>(null);
  const checked = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(`${catalogCheckedAt()}T12:00:00`),
  );

  const write = (itemId: string, status: ItemStatus) =>
    setStatus.mutate({ examId: exam.id, itemId, status, updatedAt: Date.now() });

  return (
    <section className="flex flex-col gap-4">
      {items.length === 0 ? (
        <div className={`${CARD} flex flex-col items-start gap-3`}>
          <p className="text-[15px] font-semibold text-(--color-primary-blue-dark)">
            {t(`exams.official.empty.${exam.id}`, { defaultValue: t('exams.official.empty.default') })}
          </p>
          {sourcesForExam(exam.id).map((source) => (
            <a
              key={source.id}
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[14px] font-bold text-(--color-primary-blue) underline-offset-2 hover:underline"
            >
              {t('exams.official.openSource', { owner: source.owner })}
            </a>
          ))}
        </div>
      ) : (
        <ol className="flex flex-col gap-3">
          {items.map((item, index) => {
            const status = itemStatus(statuses.data, item.id);
            const main = primaryLink(item);
            const others = item.links.filter((link) => link !== main);
            const open = entryFor === item.id;
            return (
              <li key={item.id} className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
                <div className="flex items-start gap-3 sm:gap-4">
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-(--skill-accent-soft) text-[15px] font-bold tabular-nums text-(--skill-accent-text)"
                  >
                    {index + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="text-[16px] font-bold text-(--color-primary-blue-dark)">
                        <span className="sr-only">{index + 1}. </span>
                        {item.title}
                      </h3>
                      <StatusChip status={status} />
                    </div>
                    <p className="line-clamp-1 text-[13px] font-medium text-(--color-text-secondary)">
                      {[t(`exams.page.kind.${item.kind}`), item.year ? String(item.year) : null, item.description || null]
                        .filter((part): part is string => part !== null)
                        .join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:pl-[52px]">
                  {main && (
                    <a
                      href={main.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => write(item.id, statusAfterOpen(statuses.data?.[item.id]))}
                      onAuxClick={() => write(item.id, statusAfterOpen(statuses.data?.[item.id]))}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-(--skill-accent-soft) px-4 text-[13px] font-bold text-(--skill-accent-text) transition-[filter] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
                    >
                      {t('exams.page.continue')}
                      <Icon name="arrow.up.right.square" className="size-3.5" />
                      <span className="sr-only">({t('exams.page.newTab')})</span>
                    </a>
                  )}
                  {others.map((link) => (
                    <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className={SMALL_BUTTON}>
                      {t(linkLabelKey(link.kind))}
                    </a>
                  ))}
                  <button
                    type="button"
                    className={SMALL_BUTTON}
                    aria-pressed={status === 'done'}
                    onClick={() => write(item.id, status === 'done' ? 'opened' : 'done')}
                  >
                    <Icon name={status === 'done' ? 'arrow.uturn.backward' : 'checkmark'} className="size-3.5" />
                    {status === 'done' ? t('exams.page.markNotDone') : t('exams.page.markDone')}
                  </button>
                  <button
                    type="button"
                    className={SMALL_BUTTON}
                    aria-expanded={open}
                    onClick={() => setEntryFor(open ? null : item.id)}
                  >
                    <Icon name={open ? 'xmark' : 'square.and.pencil'} className="size-3.5" />
                    {open ? t('exams.page.closeResult') : t('exams.page.enterResult')}
                  </button>
                </div>

                {open && (
                  <ScoreEntryCard
                    key={`${item.id}-${variant.id}`}
                    exam={exam}
                    variant={variant}
                    initialLabel={item.title}
                    onlySkill={item.skill ?? undefined}
                    onSaved={() => write(item.id, 'done')}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}

      {(setStatus.isError || statuses.isError) && (
        <p role="alert" className="text-[13px] font-semibold text-(--color-profile-danger)">
          {t('exams.page.statusUnavailable')}
        </p>
      )}

      <p className="text-[12px] font-medium text-(--color-muted-text)">{t('exams.official.checked', { date: checked })}</p>
    </section>
  );
};
