import { createFileRoute } from '@tanstack/react-router';

import { AuthorPage } from '@/components/share/AuthorPage';
import { PublicFrame } from '@/components/shell/PublicFrame';
import { waitForAuthReady } from '@/stores/sessionStore';

/* /u/<uid> — what one person shares publicly. Outside the signed-in area. */
export const Route = createFileRoute('/u/$uid')({
  beforeLoad: () => waitForAuthReady(),
  component: AuthorRoute,
});

function AuthorRoute() {
  const { uid } = Route.useParams();
  return (
    <PublicFrame>
      <AuthorPage uid={uid} />
    </PublicFrame>
  );
}
