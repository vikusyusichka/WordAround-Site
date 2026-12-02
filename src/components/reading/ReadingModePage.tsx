/* Page wrapper for every Reading mode screen: ContentContainer plus the mode's
   colour variables from READING_MODE_THEME. */
import type { ReactNode } from 'react';

import { ContentContainer } from '@/components/shell/ContentContainer';
import { readingThemeVars, type ReadingThemeKey } from '@/lib/readingTheme';

interface ReadingModePageProps {
  mode: ReadingThemeKey;
  children: ReactNode;
  className?: string;
}

export const ReadingModePage = ({ mode, children, className }: ReadingModePageProps) => (
  /* display: contents — the wrapper only carries the variables, it adds no box. */
  <div className="contents" style={readingThemeVars(mode)} data-reading-mode={mode}>
    <ContentContainer fluid className={className}>
      {children}
    </ContentContainer>
  </div>
);
