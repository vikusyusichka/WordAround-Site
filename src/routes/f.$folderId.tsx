import { createFileRoute } from '@tanstack/react-router';

import { SharedFolderPage } from '@/components/share/SharedFolderPage';
import { PublicFrame } from '@/components/shell/PublicFrame';
import { homeworkSearch, type HomeworkSearch } from '@/lib/assignments/model';
import { waitForAuthReady } from '@/stores/sessionStore';

/* /f/<folderId> — a shared folder. Outside the signed-in area like /s/: anyone
   with the link may open it. ?class=…&assignment=… when opened from a folder
   set-test homework, passed on to the sets. */
export const Route = createFileRoute('/f/$folderId')({
  validateSearch: (search: Record<string, unknown>): HomeworkSearch => homeworkSearch(search),
  beforeLoad: () => waitForAuthReady(),
  component: SharedFolderRoute,
});

function SharedFolderRoute() {
  const { folderId } = Route.useParams();
  const homework = Route.useSearch();
  return (
    <PublicFrame>
      <SharedFolderPage folderId={folderId} homework={homework} />
    </PublicFrame>
  );
}
