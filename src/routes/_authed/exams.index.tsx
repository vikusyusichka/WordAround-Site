/* Exams — /exams. Left empty on purpose for now: the sidebar keeps its Exams
   item, the screen itself shows nothing until it is redesigned. The exam
   pages (/exams/ielts …) and own tests (/exams/custom/…) still work by URL.

   `?tab=custom` is still accepted, because other screens link back here
   with it. */
import { createFileRoute } from '@tanstack/react-router';

import { ContentContainer } from '@/components/shell/ContentContainer';

export const Route = createFileRoute('/_authed/exams/')({
  validateSearch: (search: Record<string, unknown>): { tab?: 'custom' } => ({
    tab: search.tab === 'custom' ? 'custom' : undefined,
  }),
  component: ExamsScreen,
});

function ExamsScreen() {
  return <ContentContainer fluid>{null}</ContentContainer>;
}
