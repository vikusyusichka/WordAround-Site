/* A grid of public sets, folders or tests, drawn like the cards of one's own
   library, each opening its share page (/s/, /f/, /t/). */
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { SetItem } from '@/components/home/SetItem';
import type { DiscoverResults } from '@/hooks/useDiscover';
import { questionCount } from '@/lib/customTests/model';
import { SET_COLOR_HEX } from '@/lib/setColors';
import { previewOfShared } from '@/lib/sharedPreview';

const TILE_LINK =
  'rounded-[22px] text-left transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none md:rounded-[26px]';

interface SharedItemGridProps {
  results: DiscoverResults;
  /** Leave the author's name out of each card (on the author's own page). */
  hideAuthor?: boolean;
}

export const SharedItemGrid = ({ results, hideAuthor = false }: SharedItemGridProps) => {
  const { t } = useTranslation();
  const subtitle = (ownerName: string, count: string) =>
    hideAuthor
      ? count
      : `${t('sharedSet.byAuthor', { name: ownerName || t('sharedSet.unknownAuthor') })} · ${count}`;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {results.kind === 'sets' &&
        results.items.map((set) => (
          <Link key={set.id} to="/s/$setId" params={{ setId: set.id }} className={TILE_LINK}>
            <SetItem
              item={previewOfShared(
                set,
                subtitle(set.ownerName, t('sets.cardCount', { count: set.cardCount })),
              )}
              showsArrow={false}
              variant="tile"
            />
          </Link>
        ))}
      {results.kind === 'folders' &&
        results.items.map((folder) => (
          <Link key={folder.id} to="/f/$folderId" params={{ folderId: folder.id }} className={TILE_LINK}>
            <SetItem
              item={previewOfShared(
                folder,
                subtitle(folder.ownerName, t('sharedFolder.setCount', { count: folder.setIds.length })),
                'folder.fill',
              )}
              showsArrow={false}
              variant="tile"
            />
          </Link>
        ))}
      {results.kind === 'tests' &&
        results.items.map((test) => (
          <Link key={test.id} to="/t/$testId" params={{ testId: test.id }} className={TILE_LINK}>
            <SetItem
              item={previewOfShared(
                { id: test.id, title: test.title, colorHex: SET_COLOR_HEX.blue },
                subtitle(test.ownerName, t('discover.questionCount', { count: questionCount(test) })),
                'doc.text.fill',
              )}
              showsArrow={false}
              variant="tile"
            />
          </Link>
        ))}
    </div>
  );
};
