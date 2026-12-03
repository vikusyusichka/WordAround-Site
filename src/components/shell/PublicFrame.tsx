/* The frame around a page that can be opened from a share link — by a
   signed-in member or by a visitor without an account.

   A member gets the usual app shell, so a shared set feels like any other page
   of theirs. A visitor gets a slim bar with the brand and Sign in / Create
   account; both remember the page, so once they are in they come straight
   back to it (see lib/returnTo.ts). */
import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { HomeBackground } from '@/components/home/HomeBackground';
import { HomeIconGradientDefs } from '@/components/home/HomeIconGradientDefs';
import { AppShell } from '@/components/shell/AppShell';
import { useGoToSignIn } from '@/hooks/useGoToSignIn';
import { useSessionStore } from '@/stores/sessionStore';

export const PublicFrame = ({ children }: { children: ReactNode }) => {
  const kind = useSessionStore((s) => s.state.kind);
  if (kind === 'authenticated') return <AppShell>{children}</AppShell>;
  return <GuestFrame>{children}</GuestFrame>;
};

const GuestFrame = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation();
  const goToSignIn = useGoToSignIn();

  return (
    <div className="relative flex min-h-dvh flex-col bg-(--color-app-bg)">
      <HomeIconGradientDefs />
      <div className="pointer-events-none absolute inset-0 opacity-70">
        <HomeBackground />
      </div>

      <header className="relative z-10 border-b border-black/5">
        <div className="mx-auto flex w-full max-w-(--size-content-max) items-center gap-3 px-5 py-3.5 sm:px-8 lg:px-10">
          <Link
            to="/"
            className="mr-auto rounded-lg text-[22px] font-extrabold text-(--color-auth-title) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            WordAround
          </Link>
          <button
            type="button"
            onClick={() => goToSignIn('sign-in')}
            className="h-10 rounded-2xl px-4 text-[15px] font-semibold text-(--color-primary-blue) transition-colors hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
          >
            {t('auth.signIn')}
          </button>
          <button
            type="button"
            onClick={() => goToSignIn('sign-up')}
            className="hidden h-10 rounded-2xl bg-(--color-primary-blue-solid) px-4 text-[15px] font-semibold text-white transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none sm:block"
          >
            {t('auth.createAccount')}
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1">{children}</main>
    </div>
  );
};
