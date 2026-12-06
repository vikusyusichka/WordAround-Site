/* Mobile navigation (<lg): a top app bar (hamburger + current page title +
   profile avatar; on Home the title gives way to the Discover search and two
   icons) plus a slide-in drawer that reuses the Sidebar. */
import { useRef } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { List } from '@phosphor-icons/react';

import { HomeQuickBar } from '@/components/home/HomeQuickBar';
import { ProfileAvatar } from '@/components/profile/ProfileAvatar';
import { Sidebar } from '@/components/shell/Sidebar';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { pageCopyForPath } from '@/lib/navigation';
import { initialsFrom } from '@/lib/profileStats';
import { usePreferences } from '@/stores/preferencesStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useUiStore } from '@/stores/uiStore';

export const MobileNav = () => {
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const avatarColor = usePreferences((s) => s.avatarColor);
  const currentName = useSessionStore((s) => s.currentName);
  const currentEmail = useSessionStore((s) => s.currentEmail);
  const photoURL = useSessionStore((s) =>
    s.state.kind === 'authenticated' ? s.state.user.photoURL : null,
  );
  const isDrawerOpen = useUiStore((s) => s.isDrawerOpen);
  const openDrawer = useUiStore((s) => s.openDrawer);
  const closeDrawer = useUiStore((s) => s.closeDrawer);
  const drawerRef = useRef<HTMLDivElement>(null);

  /* While open the drawer behaves as a modal: Tab stays inside it, Escape
     closes it, and focus goes back to the Menu button afterwards. */
  useFocusTrap(drawerRef, isDrawerOpen);
  useEscapeKey(isDrawerOpen, closeDrawer);

  const copy = pageCopyForPath(pathname);
  const title = t(copy.titleKey);
  /* On Home the bar carries the Discover search and the My stats / Classes
     icons instead of the word "Home" (the page keeps a hidden heading). */
  const isHome = (pathname.replace(/\/+$/, '') || '/') === '/home';

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-black/5 bg-(--color-app-bg)/90 px-3 backdrop-blur-md">
        <button
          type="button"
          onClick={openDrawer}
          aria-label={t('nav.menu')}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-(--color-primary-blue-dark) hover:bg-(--color-hover-wash) focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          <List size={22} weight="bold" />
        </button>

        {isHome ? (
          <HomeQuickBar compact />
        ) : (
          <span className="truncate text-[17px] font-bold text-(--color-primary-blue-dark)">
            {title}
          </span>
        )}

        {/* The learner's own avatar — photo, else initials on their colour —
            the same one the Profile page shows, rather than a generic glyph. */}
        <Link
          to="/profile"
          aria-label={t('nav.profile')}
          className="grid size-9 shrink-0 place-items-center rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.08)] focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          <ProfileAvatar
            size={36}
            ringWidth={2}
            color={avatarColor}
            initials={initialsFrom(currentName, currentEmail)}
            photoURL={photoURL}
          />
        </Link>
      </header>

      <AnimatePresence>
        {isDrawerOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeDrawer}
            />
            <motion.div
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label={t('nav.menu')}
              className="fixed inset-y-0 left-0 z-50 w-[272px] max-w-[82%] bg-(--color-app-bg) shadow-[8px_0_24px_rgba(0,0,0,0.12)] lg:hidden"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            >
              <Sidebar onNavigate={closeDrawer} />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};
