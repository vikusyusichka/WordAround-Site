import { useNavigate, useRouterState } from '@tanstack/react-router';

import { rememberReturnTo } from '@/lib/returnTo';

/** Sends a visitor to sign in (or sign up), to come back to this page after
    (see lib/returnTo.ts). */
export const useGoToSignIn = () => {
  const navigate = useNavigate();
  const href = useRouterState({ select: (s) => s.location.href });
  return (screen: 'sign-in' | 'sign-up' = 'sign-in') => {
    rememberReturnTo(href);
    void navigate({ to: screen === 'sign-in' ? '/auth/sign-in' : '/auth/sign-up' });
  };
};
