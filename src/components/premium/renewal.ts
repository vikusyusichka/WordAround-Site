/* When a used-up free allowance comes back, for the limit prompt, the hints
   under AI buttons and the locked session card — all three say it the same
   way. */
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
