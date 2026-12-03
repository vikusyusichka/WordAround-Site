import { createFileRoute } from '@tanstack/react-router';

import { SharedSetPage } from '@/components/share/SharedSetPage';
import { PublicFrame } from '@/components/shell/PublicFrame';
import { waitForAuthReady } from '@/stores/sessionStore';

/* /s/<setId> — a shared set. Deliberately outside the signed-in area: anyone
   with the link may open it. Waiting for the session first only decides which
   frame to draw (the app shell for members), so it never flashes the wrong one. */
export const Route = createFileRoute('/s/$setId')({
  beforeLoad: () => waitForAuthReady(),
  component: SharedSetRoute,
});

function SharedSetRoute() {
  const { setId } = Route.useParams();
  return (
    <PublicFrame>
      <SharedSetPage setId={setId} />
    </PublicFrame>
  );
}
