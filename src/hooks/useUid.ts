/* The signed-in user's uid, or null while signed out / still resolving.
   Every data hook keys its queries on it. */
import { useSessionStore } from '@/stores/sessionStore';

export const useUid = (): string | null =>
  useSessionStore((s) => (s.state.kind === 'authenticated' ? s.state.user.uid : null));
