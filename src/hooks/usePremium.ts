/* Premium status and today's counts for the signed-in account, for screens
   that show them (Profile). Gating itself goes through allowAI / countAI in
   src/stores/premiumStore.ts. */
import { useUid } from '@/hooks/useUid';
import type { UsageEntry } from '@/lib/premium/allowance';
import { usePremiumStore } from '@/stores/premiumStore';

const NO_USAGE: UsageEntry[] = [];

export const usePremium = () => {
  const uid = useUid();
  const isPremium = usePremiumStore((s) => uid !== null && s.premiumAccounts.includes(uid));
  /* Selects the stored array itself, so the reference only changes when a
     use is recorded — a fresh `[]` here would re-render forever. */
  const usage = usePremiumStore((s) => (uid ? s.usage[uid] : undefined)) ?? NO_USAGE;

  return {
    uid,
    isPremium,
    usage,
    setPremium: (on: boolean) => {
      if (uid) usePremiumStore.getState().setPremium(uid, on);
    },
    resetUsage: () => {
      if (uid) usePremiumStore.getState().resetUsage(uid);
    },
  };
};
