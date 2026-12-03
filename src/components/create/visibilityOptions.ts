/* The three "who can see it" choices, in display order — shared by the set
   form's picker and the share dialog so both say the same thing. */
import { Globe, LinkSimple, LockSimple } from '@phosphor-icons/react';

import type { ShareVisibility } from '@/lib/sharing';

export interface VisibilityOption {
  key: ShareVisibility;
  labelKey: string;
  hintKey: string;
  Icon: typeof Globe;
}

export const VISIBILITY_OPTIONS: VisibilityOption[] = [
  {
    key: 'private',
    labelKey: 'share.visibility.private',
    hintKey: 'share.visibility.privateHint',
    Icon: LockSimple,
  },
  {
    key: 'link',
    labelKey: 'share.visibility.link',
    hintKey: 'share.visibility.linkHint',
    Icon: LinkSimple,
  },
  {
    key: 'public',
    labelKey: 'share.visibility.public',
    hintKey: 'share.visibility.publicHint',
    Icon: Globe,
  },
];
