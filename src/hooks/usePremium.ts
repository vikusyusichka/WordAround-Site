/* Premium status and today's counts for the signed-in account, for screens
   that show them (Profile, the Premium page). Gating itself goes through
   allowAI / countAI in src/stores/premiumStore.ts. */
import { useUid } from '@/hooks/useUid';
import type { BillingStatus } from '@/lib/billing';
import type { UsageEntry } from '@/lib/premium/allowance';
import { billingEnabled } from '@/lib/premium/billingFlag';
import { premiumIn, usePremiumStore } from '@/stores/premiumStore';

const NO_USAGE: UsageEntry[] = [];

export const usePremium = () => {
  const uid = useUid();
  const isPremium = usePremiumStore((s) => premiumIn(s, uid));
  /* Selects the stored array itself, so the reference only changes when a
     use is recorded — a fresh `[]` here would re-render forever. */
  const usage = usePremiumStore((s) => (uid ? s.usage[uid] : undefined)) ?? NO_USAGE;
  /** Undefined until the Worker has answered (billing on only). */
  const billing: BillingStatus | undefined = usePremiumStore((s) =>
    uid ? s.billing[uid] : undefined,
  );

  return {
    uid,
    isPremium,
    usage,
    billing,
    billingOn: billingEnabled(),
    setPremium: (on: boolean) => {
      if (uid) usePremiumStore.getState().setPremium(uid, on);
    },
    resetUsage: () => {
      if (uid) usePremiumStore.getState().resetUsage(uid);
    },
  };
};
