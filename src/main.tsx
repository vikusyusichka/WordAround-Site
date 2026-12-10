import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createRouter } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';

import { routeTree } from './routeTree.gen';
import { queryClient } from '@/lib/queryClient';
import { startCrossTabSync } from '@/lib/crossTabSync';
import { Splash } from '@/components/primitives/Splash';
import { RouteError } from '@/components/shell/RouteError';
import { registerServiceWorker } from '@/lib/registerServiceWorker';
import { i18nReady } from '@/lib/i18n';
import { applyTheme } from '@/lib/appearance';
import { usePreferences } from '@/stores/preferencesStore';
import '@/lib/firebase';
import '@/styles/index.css';

/* The stored appearance choice has to reach the root element before the first
   paint, or a reader on the dark theme gets a white flash on every load. The
   router keeps it in step afterwards (hooks/useAppliedTheme.ts), including the
   signed-out screens, which stay light. */
applyTheme(usePreferences.getState().theme);

/* A change saved in one tab shows in the site's other open tabs. */
startCrossTabSync(queryClient);

/* Kick off Firebase initialization eagerly — the SessionStore module already
   subscribes to onAuthStateChanged on import, so by the time the router
   evaluates its beforeLoad the auth state is either resolved or in flight. */

const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  /* The auth-gated routes await waitForAuthReady() in beforeLoad; show the
     splash (not a blank page) while Firebase resolves the initial state. */
  defaultPendingComponent: Splash,
  defaultPendingMs: 150,
  /* Reloads by itself when a tab left open across a deploy asks for a file
     the new build no longer has; any other error shows as before. */
  defaultErrorComponent: RouteError,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found in index.html');
}

/* Wait for the stored interface language before the first paint — otherwise a
   reader who picked, say, Greek sees a flash of English on every load. */
void i18nReady.then(() => {
  createRoot(rootElement).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );

  registerServiceWorker();
});
