/* Asks the Worker what the signed-in account's subscription gives and puts
   the answer in premiumStore, where allowAI and every Premium screen read it.
   Mounted once, in AppShell. Billing off: does nothing.

   Asked on arrival, when the tab comes back into focus (someone may have
   cancelled in Paddle's page in another tab) and every 10 minutes. If the
   Worker cannot be reached, the last answer stays; with none yet, the account
   counts as free — the Worker still serves Premium models to a subscriber,
   only the "N left" hints would be off. */
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useUid } from '@/hooks/useUid';
import { fetchBillingStatus } from '@/lib/billing';
import { billingEnabled } from '@/lib/premium/billingFlag';
import { usePremiumStore } from '@/stores/premiumStore';

export const billingQueryKey = (uid: string | null) => ['billing', uid] as const;

export const useBillingSync = (): void => {
  const uid = useUid();
  const on = billingEnabled() && uid !== null;
  const { data } = useQuery({
    queryKey: billingQueryKey(uid),
    queryFn: ({ signal }) => fetchBillingStatus(signal),
    enabled: on,
    staleTime: 60_000,
    refetchInterval: 10 * 60_000,
    refetchOnWindowFocus: true,
    retry: 2,
  });

  useEffect(() => {
    if (uid && data) usePremiumStore.getState().setBilling(uid, data);
  }, [uid, data]);
};

/** Ask again now; resolves with whether the account has Premium. */
export const useRefreshBilling = () => {
  const queryClient = useQueryClient();
  const uid = useUid();
  return async (): Promise<boolean> => {
    if (!uid) return false;
    const status = await queryClient.fetchQuery({
      queryKey: billingQueryKey(uid),
      queryFn: ({ signal }) => fetchBillingStatus(signal),
      staleTime: 0,
    });
    usePremiumStore.getState().setBilling(uid, status);
    return status.premium;
  };
};
