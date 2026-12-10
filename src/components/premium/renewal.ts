/* When a used-up free allowance comes back, for the limit prompt, the hints
   under AI buttons and the locked session card — all three say it the same
   way. */
import type { TFunction } from 'i18next';

import { addLocalDays } from '@/lib/localDay';
import { nextFreeAt, type AllowanceKind, type UsageEntry } from '@/lib/premium/allowance';

/** null when the allowance is back tomorrow (or already); otherwise the day it
    is back, written for `lang` ("9 December"). */
export const renewalDate = (
  usage: UsageEntry[],
  kind: AllowanceKind,
  now: number,
  lang: string | undefined,
): string | null => {
  const next = nextFreeAt(usage, kind, now);
  if (next <= addLocalDays(now, 1)) return null;
  return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long' }).format(next);
};

/** "The free allowance renews at 00:00, in 5 h 12 min." — or, when that is
    later than tomorrow, "…renews on 9 December." The bare "renews tomorrow"
    didn't say when to come back (QA). `form` picks the full sentence of the
    limit prompt or the short tail of the hint under a button. */
export const renewalText = (
  usage: UsageEntry[],
  kind: AllowanceKind,
  now: number,
  lang: string | undefined,
  t: TFunction,
  form: 'limit' | 'hint',
): string => {
  const date = renewalDate(usage, kind, now, lang);
  if (date) return t(`premium.${form}.renewsOn`, { date });
  const next = Math.max(nextFreeAt(usage, kind, now), now);
  const minutesLeft = Math.max(1, Math.ceil((next - now) / 60_000));
  const h = Math.floor(minutesLeft / 60);
  const m = minutesLeft % 60;
  const left =
    h > 0 ? t('premium.duration.hoursMinutes', { h, m }) : t('premium.duration.minutes', { m });
  const time = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(next);
  return t(`premium.${form}.renewsTomorrow`, { time, left });
};
