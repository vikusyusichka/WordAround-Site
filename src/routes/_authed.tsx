import { useEffect } from 'react';
import { createFileRoute, Outlet, redirect, useNavigate } from '@tanstack/react-router';

import { AppShell } from '@/components/shell/AppShell';
import { useReminderScheduler } from '@/hooks/useReminderScheduler';
import { rememberReturnTo, takeReturnTo } from '@/lib/returnTo';
import { useSessionStore, waitForAuthReady } from '@/stores/sessionStore';

/* Pathless layout route for the whole signed-in area. Runs the auth-gate once,
   then renders the web app shell around every child page. */
export const Route = createFileRoute('/_authed')({
  beforeLoad: async ({ location }) => {
    await waitForAuthReady();
    const state = useSessionStore.getState().state;
    if (state.kind === 'loggedOut') {
      rememberReturnTo(location.href);
      throw redirect({ to: '/auth/sign-in' });
    }
    if (state.kind === 'emailVerificationRequired') {
      rememberReturnTo(location.href);
      throw redirect({ to: '/verify-email' });
    }

    /* Signed in. Every sign-in path (password, Google, magic link, email
       verification) ends on /home; if the visitor was on their way somewhere
       before signing in, that wins — once. */
    const pending = takeReturnTo();
    if (pending && pending !== location.href) throw redirect({ href: pending });
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const navigate = useNavigate();
  const sessionState = useSessionStore((s) => s.state);

  /* Practice reminders live as long as the signed-in session does. */
  useReminderScheduler();

  /* React to sign-out / session loss that happens while already inside. */
  useEffect(() => {
    if (sessionState.kind === 'loggedOut') {
      void navigate({ to: '/auth/sign-in' });
    } else if (sessionState.kind === 'emailVerificationRequired') {
      void navigate({ to: '/verify-email' });
    }
  }, [sessionState, navigate]);

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
