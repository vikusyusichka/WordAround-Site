/* The router's error screen. One error gets special treatment: a screen whose
   code file could not be loaded because this tab is still on the previous
   deploy, or the new deploy has not reached this edge yet. That one reloads
   the page by itself, a few times with growing pauses (see lib/staleBuild.ts),
   and shows the splash meanwhile, instead of a red "Something went wrong!"
   that only a manual reload would clear. Every other error shows the
   router's usual screen, as before. */
import { useEffect } from 'react';
import { ErrorComponent, type ErrorComponentProps } from '@tanstack/react-router';

import { Splash } from '@/components/primitives/Splash';
import { claimStaleBuildReload, isStaleBuildError } from '@/lib/staleBuild';

export const RouteError = ({ error }: ErrorComponentProps) => {
  const reloadIn = isStaleBuildError(error) ? claimStaleBuildReload() : null;

  useEffect(() => {
    if (reloadIn === null) return;
    const timer = window.setTimeout(() => window.location.reload(), reloadIn);
    return () => window.clearTimeout(timer);
  }, [reloadIn]);

  if (reloadIn !== null) return <Splash />;
  return <ErrorComponent error={error} />;
};
