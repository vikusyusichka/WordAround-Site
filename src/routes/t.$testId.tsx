import { createFileRoute } from '@tanstack/react-router';

import { SharedTestPage } from '@/components/share/SharedTestPage';
import { PublicFrame } from '@/components/shell/PublicFrame';
import { waitForAuthReady } from '@/stores/sessionStore';

/* /t/<testId> — someone's own test, shared by link. Outside the signed-in
   area like /s/: anyone with the link may see what the test is. */
export const Route = createFileRoute('/t/$testId')({
  beforeLoad: () => waitForAuthReady(),
  component: SharedTestRoute,
});

function SharedTestRoute() {
  const { testId } = Route.useParams();
  return (
    <PublicFrame>
      <SharedTestPage testId={testId} />
    </PublicFrame>
  );
}
