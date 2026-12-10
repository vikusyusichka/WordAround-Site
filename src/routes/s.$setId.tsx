import { createFileRoute } from '@tanstack/react-router';

import { SharedSetPage } from '@/components/share/SharedSetPage';
import { PublicFrame } from '@/components/shell/PublicFrame';
import { homeworkSearch, type HomeworkSearch } from '@/lib/assignments/model';
import { waitForAuthReady } from '@/stores/sessionStore';

/* /s/<setId> — a shared set. Deliberately outside the signed-in area: anyone
   with the link may open it. Waiting for the session first only decides which
   frame to draw (the app shell for members), so it never flashes the wrong one.
   ?class=…&assignment=… when reached from a folder homework: its Test gets it. */
export const Route = createFileRoute('/s/$setId')({
  validateSearch: (search: Record<string, unknown>): HomeworkSearch => homeworkSearch(search),
  beforeLoad: () => waitForAuthReady(),
  component: SharedSetRoute,
});

function SharedSetRoute() {
  const { setId } = Route.useParams();
  const homework = Route.useSearch();
  return (
    <PublicFrame>
      <SharedSetPage setId={setId} homework={homework} />
    </PublicFrame>
  );
}
