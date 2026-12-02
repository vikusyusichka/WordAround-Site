/* Headers for requests to OUR Cloudflare Worker: adds the signed-in user's
   Firebase ID token so the Worker can check who is calling and rate-limit per
   user (docs/worker-auth/README.md).

   Only for env.aiWorkerUrl. Never use it for third-party APIs (LanguageTool,
   MyMemory, Datamuse, Wikipedia) — that would hand them the user's token.

   Gated by VITE_AI_WORKER_SEND_AUTH: the deployed Worker must allow the
   Authorization header first, or every AI call fails its CORS preflight. */
import { getAuth } from 'firebase/auth';

import { env } from '@/lib/env';

export const workerHeaders = async (
  headers: Record<string, string> = {},
): Promise<Record<string, string>> => {
  if (!env.aiWorkerSendAuth) return headers;
  const user = getAuth().currentUser;
  if (!user) return headers;
  try {
    /* Cached by the SDK and refreshed by it when it is near expiry. */
    const token = await user.getIdToken();
    return { ...headers, Authorization: `Bearer ${token}` };
  } catch {
    /* Offline token refresh: send without it and let the Worker decide —
       in "optional" mode the request still works. */
    return headers;
  }
};
