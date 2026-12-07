/* The streak card on Home. A big flame in the middle with the number of days
   sitting in the flame's hollow, the way an emoji would draw it; "Streak"
   above and "days" below. The decorative blob and sparkles stay behind it.

   The number scales with the flame (container query units), so it fits the
   hollow on a phone's square card and on the computer's taller one alike. */
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { StatBlobShape } from '@/components/home/blobs';
import type { StatCardItem } from '@/lib/homeTypes';

interface StatCardProps {
  item: StatCardItem;
}

/* viewBox 0 0 100 120: an outer flame with a tongue licking up on the left,
   and a teardrop hollow low in the middle where the number goes. */
const FLAME =
  'M50 2C54 18 66 28 76 40C88 54 94 70 92 86C89 106 72 118 50 118C28 118 10 106 8 86C6 68 14 54 24 44C26 56 32 62 38 64C34 44 38 22 50 2Z';
const HOLLOW = 'M50 50C58 62 72 72 72 88C72 101 62 110 50 110C38 110 28 101 28 88C28 74 42 64 50 50Z';

/** Smaller type as the number grows, so 365 still fits the hollow. */
const numberSize = (value: string) =>
  value.length <= 1 ? '30cqw' : value.length === 2 ? '27cqw' : value.length === 3 ? '20cqw' : '15cqw';

export const StatCard = ({ item }: StatCardProps) => {
  const { t } = useTranslation();
  const gradientId = useId();

  return (
    <div className="h-full w-full">
      <div
        className="relative flex h-full min-h-[122px] w-full flex-col overflow-hidden rounded-[20px] border border-(--color-surface)/95 shadow-[0_6px_10px_rgba(0,0,0,0.08)]"
        style={{ background: item.backgroundColor }}
      >
        {/* Decorative blob — bottom-trailing. small 64×54 / large 78×66. */}
        <StatBlobShape
          color={item.blobColor}
          opacity={0.78}
          className="absolute right-[-20px] bottom-[13px] h-[54px] w-[64px] md:right-[-24px] md:bottom-[16px] md:h-[66px] md:w-[78px]"
        />

        <Icon
          name="sparkle"
          className="absolute top-[18%] right-[16%] size-[9px] md:size-[11px]"
          style={{ color: item.accentColor, opacity: 0.45 }}
        />
        <Icon
          name="sparkle"
          className="absolute top-[34%] left-[12%] size-[6px] md:size-[8px]"
          style={{ color: item.accentColor, opacity: 0.32 }}
        />
        <Icon
          name="sparkle"
          className="absolute top-[46%] right-[10%] size-[5px] md:size-[7px]"
          style={{ color: item.accentColor, opacity: 0.3 }}
        />

        <span
          className="relative max-w-full truncate px-3 pt-[12px] text-center text-[12px] leading-none font-bold md:pt-[14px] md:text-[13px]"
          style={{ color: item.titleColor }}
        >
          {t(item.titleKey)}
        </span>

        <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-1.5">
          <div className="relative aspect-[5/6] h-full max-h-[150px] min-h-[64px] [container-type:inline-size]">
            <svg
              viewBox="0 0 100 120"
              aria-hidden
              className="absolute inset-0 size-full drop-shadow-[0_4px_6px_rgba(171,92,5,0.22)]"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: `color-mix(in srgb, ${item.accentColor} 65%, #ffe27a)` }} />
                  <stop offset="100%" style={{ stopColor: `color-mix(in srgb, ${item.accentColor} 70%, #f0641e)` }} />
                </linearGradient>
              </defs>
              <path d={FLAME} fill={`url(#${gradientId})`} />
              <path d={HOLLOW} style={{ fill: item.backgroundColor }} />
            </svg>
            {/* Centred on the hollow: x 50, y 88 of the 100 × 120 flame. */}
            <span
              className="absolute top-[73.5%] left-1/2 -translate-x-1/2 -translate-y-1/2 leading-none font-extrabold tabular-nums"
              style={{ color: item.valueColor, fontSize: numberSize(item.value) }}
            >
              {item.value}
            </span>
          </div>
        </div>

        <span
          className="relative max-w-full truncate px-3 pb-[10px] text-center text-[11px] leading-none font-semibold md:pb-[12px] md:text-[12px]"
          style={{ color: item.subtitleColor }}
        >
          {t(item.subtitleKey)}
        </span>
      </div>
    </div>
  );
};
