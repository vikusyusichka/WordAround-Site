import { createFileRoute } from '@tanstack/react-router';

import { SharedFolderPage } from '@/components/share/SharedFolderPage';
import { PublicFrame } from '@/components/shell/PublicFrame';
import { waitForAuthReady } from '@/stores/sessionStore';

/* /f/<folderId> — a shared folder. Outside the signed-in area like /s/: anyone
   with the link may open it. */
export const Route = createFileRoute('/f/$folderId')({
  beforeLoad: () => waitForAuthReady(),
  component: SharedFolderRoute,
});

function SharedFolderRoute() {
  const { folderId } = Route.useParams();
  return (
    <PublicFrame>
      <SharedFolderPage folderId={folderId} />
    </PublicFrame>
  );
}
