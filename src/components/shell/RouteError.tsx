/* The router's error screen. One error gets special treatment: a screen whose
   code file could not be loaded because this tab is still on the previous
   deploy. That one reloads the page by itself (see lib/staleBuild.ts) and shows
   the splash meanwhile, instead of a red "Something went wrong!" that only a
   manual reload would clear. Every other error shows the router's usual
   screen, as before. */
import { useEffect } from 'react';
import { ErrorComponent, type ErrorComponentProps } from '@tanstack/react-router';

import { Splash } from '@/components/primitives/Splash';
import { claimStaleBuildReload, isStaleBuildError } from '@/lib/staleBuild';

export const RouteError = ({ error }: ErrorComponentProps) => {
  const reloading = isStaleBuildError(error) && claimStaleBuildReload();

  useEffect(() => {
    if (reloading) window.location.reload();
  }, [reloading]);

  if (reloading) return <Splash />;
  return <ErrorComponent error={error} />;
};
