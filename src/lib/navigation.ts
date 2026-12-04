/* Single source of truth for the web app-shell navigation: the sidebar/drawer
   items (grouped), and the per-route page header copy. Everything is keyed by
   route path so the URL is the source of truth (no in-page tab state). All
   labels are i18n keys resolved at render. */

export interface NavItem {
  /** Stable id (also used for keys / active matching). */
  id: string;
  /** Destination path. */
  to: string;
  /** i18n key for the label. */
  labelKey: string;
  /** SF-symbol name resolved by <Icon> (outline + fill variants where useful). */
  icon: string;
  iconActive?: string;
}

export interface NavGroup {
  /** i18n key for the group heading, or null for an ungrouped top item. */
  labelKey: string | null;
  items: NavItem[];
}

/* Grouped nav shown in the sidebar and the mobile drawer. Order = display order.
   Profile is rendered separately (pinned to the bottom of the sidebar). */
export const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: null,
    items: [{ id: 'home', to: '/home', labelKey: 'nav.home', icon: 'house', iconActive: 'house.fill' }],
  },
  {
    labelKey: 'nav.group.practice',
    items: [
      { id: 'speaking', to: '/practice/speaking', labelKey: 'nav.speaking', icon: 'bubble.left.and.bubble.right' },
      { id: 'listening', to: '/practice/listening', labelKey: 'nav.listening', icon: 'headphones' },
      { id: 'reading', to: '/practice/reading', labelKey: 'nav.reading', icon: 'book' },
      { id: 'writing', to: '/practice/writing', labelKey: 'nav.writing', icon: 'pencil.and.scribble' },
      { id: 'exams', to: '/exams', labelKey: 'nav.exams', icon: 'graduationcap', iconActive: 'graduationcap.fill' },
    ],
  },
  {
    labelKey: 'nav.group.library',
    items: [
      { id: 'folders', to: '/folders', labelKey: 'nav.folders', icon: 'folder', iconActive: 'folder.fill' },
      { id: 'sets', to: '/sets', labelKey: 'nav.sets', icon: 'square.stack.3d.up' },
      { id: 'notes', to: '/notes', labelKey: 'nav.notes', icon: 'note.text', iconActive: 'note.text.fill' },
    ],
  },
];

/* The tiles at the top of Home, not in the sidebar: what other people share,
   what I practised, my classes. Each says in a line what it is for. */
export interface HomeShortcut extends NavItem {
  /** i18n key for the one-line description under the label. */
  descriptionKey: string;
}

export const HOME_SHORTCUTS: HomeShortcut[] = [
  /* What other people share publicly. */
  { id: 'discover', to: '/discover', labelKey: 'nav.discover', descriptionKey: 'discover.subtitle', icon: 'magnifyingglass' },
  /* What I practised and how it went — the same page a teacher sees. */
  { id: 'stats', to: '/stats', labelKey: 'nav.stats', descriptionKey: 'stats.subtitle', icon: 'chart.bar.fill' },
  /* Classes I teach and classes I'm in. */
  { id: 'classes', to: '/classes', labelKey: 'nav.classes', descriptionKey: 'classes.subtitle', icon: 'person.2.fill' },
];

/* Pages reached from Home's tiles. With no sidebar item of their own, the
   sidebar shows the reader is under Home there; joining a class belongs with
   Classes. */
export const isHomeSection = (pathname: string): boolean => {
  const path = pathname.replace(/\/+$/, '') || '/';
  const sections = ['/home', '/join', ...HOME_SHORTCUTS.map((s) => s.to)];
  return sections.some((s) => path === s || path.startsWith(`${s}/`));
};

/* Profile — pinned bottom of the sidebar / top-right on mobile. */
export const PROFILE_NAV: NavItem = {
  id: 'profile',
  to: '/profile',
  labelKey: 'nav.profile',
  icon: 'person',
  iconActive: 'person.fill',
};

/* The signed-out screens stay light whatever the preference says. They are a
   drawn brand page — a hero illustration, gradients, a light panel — and the
   reader arriving at them has not chosen a theme yet. Repainting that
   illustration for dark is real design work with no one asking for it.

   Deny-list rather than allow-list: a new signed-in screen should get the dark
   theme without anyone remembering to add it here. */
const LIGHT_ONLY_PREFIXES = ['/onboarding', '/auth', '/verify-email'];

export const allowsDarkTheme = (pathname: string): boolean => {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return false;
  return !LIGHT_ONLY_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
};

export type PracticeMode = 'speaking' | 'listening' | 'reading' | 'writing';

export const PRACTICE_MODES: PracticeMode[] = ['speaking', 'listening', 'reading', 'writing'];

export const isPracticeMode = (v: string): v is PracticeMode =>
  (PRACTICE_MODES as string[]).includes(v);

/* The mobile create FAB (bottom-center "+") is a library shortcut: it only
   creates a folder or a set, and it floats over whatever sits at the bottom of
   the screen. So it belongs to the library hubs only — every focused screen (a
   practice mode or session, an open set, an editor, profile) hides it, because
   there it just covers the page's own bottom controls. Allow-list, so a new
   focused route is hidden by default. */
const CREATE_FAB_HUBS = ['/home', '/folders', '/sets', '/notes'];

export const showsCreateFab = (pathname: string): boolean => {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (CREATE_FAB_HUBS.includes(path)) return true;
  /* A folder's contents is a library listing too (but /folders/new is a form). */
  return path.startsWith('/folders/') && path !== '/folders/new';
};

/* Page header copy, keyed by route. Ports HomeViewModel.headerTitle /
   headerSubtitle. Returns i18n keys; the profile subtitle is the live email,
   handled by the caller (returns `subtitleKey: null`). */
export interface PageCopy {
  titleKey: string;
  subtitleKey: string | null;
}

const PRACTICE_COPY: Record<PracticeMode, PageCopy> = {
  speaking: { titleKey: 'nav.speaking', subtitleKey: 'home.subtitle.speaking' },
  listening: { titleKey: 'nav.listening', subtitleKey: 'home.subtitle.listening' },
  reading: { titleKey: 'nav.reading', subtitleKey: 'home.subtitle.reading' },
  writing: { titleKey: 'nav.writing', subtitleKey: 'home.subtitle.writing' },
};

/* Home has no visible header — its tiles sit at the top — so the phone's top
   bar just names it. */
export const HOME_COPY: PageCopy = { titleKey: 'nav.home', subtitleKey: null };

export const pageCopyForPath = (pathname: string): PageCopy => {
  if (pathname.startsWith('/practice/speaking/conversation')) {
    return { titleKey: 'speaking.conversation.title', subtitleKey: 'speaking.conversation.subtitle' };
  }
  if (pathname.startsWith('/practice/speaking/free')) {
    return { titleKey: 'speaking.free.title', subtitleKey: 'speaking.free.subtitle' };
  }
  if (pathname.startsWith('/practice/speaking/picture')) {
    return { titleKey: 'speaking.picture.title', subtitleKey: 'speaking.picture.subtitle' };
  }
  if (pathname.startsWith('/practice/speaking/debate')) {
    return { titleKey: 'speaking.debate.title', subtitleKey: 'speaking.debate.subtitle' };
  }
  if (pathname.startsWith('/practice/speaking/shadowing')) {
    return { titleKey: 'speaking.shadowing.title', subtitleKey: 'speaking.shadowing.subtitle' };
  }
  if (pathname.startsWith('/practice/speaking/pronunciation')) {
    return { titleKey: 'speaking.pronunciation.title', subtitleKey: 'speaking.pronunciation.subtitle' };
  }
  if (pathname.startsWith('/practice/listening/from-text')) {
    return { titleKey: 'listening.fromText.title', subtitleKey: 'listening.fromText.subtitle' };
  }
  if (pathname.startsWith('/practice/listening/import-audio')) {
    return { titleKey: 'listening.importAudio.title', subtitleKey: 'listening.importAudio.subtitle' };
  }
  if (pathname.startsWith('/practice/listening/import-video')) {
    return { titleKey: 'listening.importVideo.title', subtitleKey: 'listening.importVideo.subtitle' };
  }
  if (pathname.startsWith('/practice/listening/saved')) {
    return { titleKey: 'listening.saved.title', subtitleKey: 'listening.saved.subtitle' };
  }
  if (pathname.startsWith('/practice/reading/my-texts')) {
    return { titleKey: 'reading.myTexts.title', subtitleKey: 'reading.myTexts.subtitle' };
  }
  if (pathname.startsWith('/practice/reading/from-sets')) {
    return { titleKey: 'reading.fromSets.title', subtitleKey: 'reading.fromSets.subtitle' };
  }
  if (pathname.startsWith('/practice/reading/speed')) {
    return { titleKey: 'reading.speed.title', subtitleKey: 'reading.speed.subtitle' };
  }
  if (pathname.startsWith('/practice/reading/story')) {
    return { titleKey: 'reading.story.title', subtitleKey: 'reading.story.subtitle' };
  }
  if (pathname.startsWith('/practice/reading/session')) {
    return { titleKey: 'nav.reading', subtitleKey: 'home.subtitle.reading' };
  }
  if (pathname.startsWith('/practice/writing/essays')) {
    return { titleKey: 'writing.essays.title', subtitleKey: 'writing.essays.subtitle' };
  }
  if (pathname.startsWith('/practice/writing/write-words')) {
    return { titleKey: 'writing.writeWords.title', subtitleKey: 'writing.writeWords.subtitle' };
  }
  if (pathname.startsWith('/practice/')) {
    const mode = pathname.slice('/practice/'.length);
    if (isPracticeMode(mode)) return PRACTICE_COPY[mode];
  }
  if (pathname.startsWith('/exams')) return { titleKey: 'exams.title', subtitleKey: 'exams.subtitle' };
  if (pathname.startsWith('/folders')) return { titleKey: 'home.title.folders', subtitleKey: 'home.subtitle.folders' };
  if (pathname.startsWith('/sets')) return { titleKey: 'home.title.sets', subtitleKey: 'home.subtitle.sets' };
  /* What people share: a set, folder or test by link, an author's page. */
  if (pathname.startsWith('/s/')) return { titleKey: 'sharedSet.pageTitle', subtitleKey: 'sharedSet.pageSubtitle' };
  if (pathname.startsWith('/f/')) return { titleKey: 'sharedFolder.pageTitle', subtitleKey: 'sharedFolder.pageSubtitle' };
  if (pathname.startsWith('/t/')) return { titleKey: 'sharedTest.pageTitle', subtitleKey: 'sharedTest.pageSubtitle' };
  if (pathname.startsWith('/u/')) return { titleKey: 'author.title', subtitleKey: 'author.subtitle' };
  if (pathname.startsWith('/discover')) return { titleKey: 'discover.title', subtitleKey: 'discover.subtitle' };
  if (pathname.startsWith('/stats')) return { titleKey: 'stats.title', subtitleKey: 'stats.subtitle' };
  if (pathname.startsWith('/classes')) return { titleKey: 'classes.title', subtitleKey: 'classes.subtitle' };
  if (pathname.startsWith('/join/')) return { titleKey: 'classes.join.pageTitle', subtitleKey: 'classes.subtitle' };
  if (pathname.startsWith('/notes')) return { titleKey: 'nav.notes', subtitleKey: 'writing.grammar.subtitle' };
  /* The profile sub-screens keep the Profile header and put their own title
     beside the back button, the way iOS ProfileSubScreenHeader does. */
  if (pathname.startsWith('/profile')) {
    return { titleKey: 'home.title.profile', subtitleKey: 'profile.subtitle' };
  }
  return HOME_COPY;
};
