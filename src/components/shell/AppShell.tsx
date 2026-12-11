/* Responsive web app shell. ≥lg: a persistent left Sidebar + scrollable main.
   <lg: a MobileNav top bar + slide-in drawer. Ambient blob background for the
   brand feel. Pages render their own ContentContainer + PageHeader inside the
   <Outlet/>. */
import type { ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';

import { HomeBackground } from '@/components/home/HomeBackground';
import { HomeIconGradientDefs } from '@/components/home/HomeIconGradientDefs';
import { Icon } from '@/components/primitives/Icon';
import { CreateMenuOverlay } from '@/components/shell/CreateMenuOverlay';
import { MobileNav } from '@/components/shell/MobileNav';
import { OfflineBanner } from '@/components/shell/OfflineBanner';
import { PremiumLimitDialog } from '@/components/premium/PremiumLimitDialog';
import { Sidebar } from '@/components/shell/Sidebar';
import { useBillingSync } from '@/hooks/useBillingSync';
import { showsCreateFab } from '@/lib/navigation';
import { useUiStore } from '@/stores/uiStore';

interface AppShellProps {
  children: ReactNode;
}

export const AppShell = ({ children }: AppShellProps) => {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isDrawerOpen = useUiStore((s) => s.isDrawerOpen);
  const isCreateMenuOpen = useUiStore((s) => s.isCreateMenuOpen);
  const toggleCreateMenu = useUiStore((s) => s.toggleCreateMenu);
  const closeCreateMenu = useUiStore((s) => s.closeCreateMenu);
  /* Premium from the account's subscription, when payment is on. */
  useBillingSync();

  /* The create FAB only belongs to the library hubs (see showsCreateFab), and
     it steps aside while the drawer is open. Where it does show, the main
     column reserves room for it so it never covers the last row of content. */
  const showFab = showsCreateFab(pathname) && !isDrawerOpen;

  return (
    /* --app-bar-h: how tall the phone's sticky top bar is, so a page's own
       sticky strip (the Discover search) can sit just under it. 0 on a
       computer and outside the app shell. */
    <div className="relative flex min-h-dvh bg-(--color-app-bg) [--app-bar-h:3.75rem] lg:[--app-bar-h:0px]">
      <HomeIconGradientDefs />
      {/* Ambient decoration — sits behind everything, in the gutters. */}
      <div className="pointer-events-none absolute inset-0 opacity-70">
        <HomeBackground />
      </div>

      {/* Desktop sidebar */}
      <aside className="relative z-10 hidden w-(--spacing-shell-sidebar) shrink-0 border-r border-black/5 lg:block">
        <div className="sticky top-0 h-dvh">
          <Sidebar />
        </div>
      </aside>

      {/* Main column */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <OfflineBanner />
        {/* The wrapper is what sticks: `sticky` on the header inside it had
            only the wrapper's own height to move in, so the bar scrolled away
            with the page. */}
        <div className="sticky top-0 z-30 lg:hidden">
          <MobileNav />
        </div>
        <main className={`flex-1 ${showFab ? 'pb-24 lg:pb-0' : ''}`}>{children}</main>
      </div>

      {/* Mobile create — signature radial "fan" (desktop uses the sidebar dropdown). */}
      {showFab && (
        <button
          type="button"
          onClick={toggleCreateMenu}
          aria-label="Create"
          aria-expanded={isCreateMenuOpen}
          className="fixed bottom-6 left-1/2 z-[60] grid size-[60px] -translate-x-1/2 place-items-center rounded-full bg-(--color-home-brand) shadow-[0_6px_14px_rgba(43,92,250,0.32)] lg:hidden"
        >
          <motion.span
            className="grid place-items-center"
            animate={{ rotate: isCreateMenuOpen ? 45 : 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 22 }}
          >
            <Icon name="plus" className="size-[30px] text-white" />
          </motion.span>
        </button>
      )}

      <CreateMenuOverlay isOpen={isCreateMenuOpen} onClose={closeCreateMenu} />

      {/* "Free allowance used up" — opened by allowAI() from any AI feature. */}
      <PremiumLimitDialog />
    </div>
  );
};
