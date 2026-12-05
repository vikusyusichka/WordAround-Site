# Locking down the AI Worker

> **Status 2026-12-05: steps 1, 2 and 4 are live.** The Worker (version `0d16b793`) runs
> `auth.js` with `AUTH_MODE = "optional"` and the origin list below; the web build sends the token
> (`.env.production`). Checked live: a forged token gets `401`, a request without one (iOS) works,
> and a real signed-in session on the live site passed the check on every request (`wrangler
> tail`, no `auth rejected`). Before the first deploy the live code was downloaded and compared
> with the iOS repo's `ebb72c2`: identical. The Worker source with this change is `132962f` and
> later on `feature/home-screen-update` in the iOS repo.
> Next: per-user counting of AI actions (the Worker now knows the uid for web requests); step 3
> (iOS sends the token) and step 5 (`"required"`) wait on the iOS decision.

**Problem.** The Cloudflare Worker that holds the Gemini / Groq / Cerebras / Cohere / DeepSeek /
Azure / Unsplash keys answers anyone. Its URL ships in the public web bundle, CORS is `*`,
and there is no sign-in check or rate limit, so anyone can run up the bills or exhaust the
free quotas for real users.

**Fix.** Each app sends the user's Firebase ID token. The Worker verifies it against Google's
public keys (no Admin SDK, no extra secret), rate-limits per user, and only lets the site's own
origins call it from a browser.

Checked on 2026-12-02 against the live Worker: its preflight answers
`Access-Control-Allow-Headers: Content-Type` only. **So the web app must not send the token
until step 1 is deployed** — every AI request would fail its CORS preflight. That is why the web
side is behind a flag that is off by default.

## Files

| File | What |
|---|---|
| `docs/worker-auth/auth.js` | Drop-in module for the Worker: `withAuth(app)` wrapper (CORS + token check + rate limit). Plain JS, no dependencies |
| `docs/worker-auth/auth.test.mjs` | 21 tests with real RS256-signed tokens. Run: `node --test docs/worker-auth/auth.test.mjs` |
| `src/lib/workerAuth.ts` | Web: `workerHeaders()` adds `Authorization: Bearer <token>` when `VITE_AI_WORKER_SEND_AUTH=true` |
| 7 web services | Every request to the Worker goes through `workerHeaders()`. Third-party APIs (LanguageTool, MyMemory, Datamuse, Wikipedia) deliberately do **not** get the token |

The draft lives in this repo because the Worker's source is in the iOS repo, and the local copy
here (`vikusyusichka-WordAround-3e1de26/`) is a stale `develop` snapshot. `auth.js` does not
depend on any endpoint's code, so it fits whatever version is deployed.

## Hooking it into the Worker (iOS repo, `cloudflare/wordaround-gemini-proxy`)

1. Copy `auth.js` to `src/auth.js`.
2. In `src/index.js`, wrap the existing export — the endpoints are untouched:

   ```js
   import { withAuth } from "./auth.js";

   const app = {
     async fetch(request, env) {
       // …the existing body of `fetch`, unchanged…
     },
   };

   export default withAuth(app);
   ```

   (i.e. `export default {` becomes `const app = {`, plus the two lines above.)
3. `wrangler.toml`:

   ```toml
   keep_vars = true             # top level: keep variables set in the dashboard

   [vars]
   FIREBASE_PROJECT_ID = "wordaround-97f86"
   AUTH_MODE = "off"            # step 1; then "optional", then "required"
   ALLOWED_ORIGINS = "https://wordaround-site.pages.dev,https://*.wordaround-site.pages.dev,http://localhost:*"
   RATE_LIMIT_PER_MINUTE = "30" # only used without the binding below

   # Recommended: a real per-user limit shared across all Worker instances.
   # Workers Rate Limiting API (period must be 10 or 60 seconds). Check the
   # current Cloudflare docs for the exact syntax for your wrangler version and
   # whether it is included in your plan; without it the module falls back to a
   # per-instance in-memory counter, which is only a speed bump.
   [[unsafe.bindings]]
   name = "AI_LIMITER"
   type = "ratelimit"
   namespace_id = "1001"
   simple = { limit = 60, period = 60 }
   ```

## Rollout — in this order

Each step is safe on its own and can be undone by redeploying the previous Worker version.

| Step | Where | Change | What users notice |
|---|---|---|---|
| 1 ✅ | Worker | Deploy with `AUTH_MODE = "off"` and `ALLOWED_ORIGINS` set | Nothing. Preflight now allows `Authorization`; other websites can no longer call it from a browser |
| 2 ✅ | Web | `VITE_AI_WORKER_SEND_AUTH=true` in `.env.production` (committed; not secret) | Nothing |
| 3 | iOS | Send the token on every Worker request (snippet below), ship an update | Nothing |
| 4 ✅ | Worker | `AUTH_MODE = "optional"` — tokens that are present must be valid; missing ones still pass | Nothing for up-to-date apps |
| 5 | Worker | Once most iOS users have updated: `AUTH_MODE = "required"` | **Old iOS versions lose AI features** — consider a forced-update prompt first |

Check after step 1 (should list `Authorization`):

```powershell
curl.exe -s -i -X OPTIONS "<worker url>" -H "Origin: https://wordaround-site.pages.dev" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: authorization,content-type"
```

Check after step 5 (should be `401`):

```powershell
curl.exe -s -o NUL -w "%{http_code}" -X POST "<worker url>" -H "Content-Type: application/json" -d "{\"prompt\":\"hi\",\"task\":\"essay_generation\"}"
```

## iOS side (step 3)

Wherever the app builds a `URLRequest` for the Worker:

```swift
if let user = Auth.auth().currentUser {
    let token = try await user.getIDToken()   // cached; refreshed by the SDK near expiry
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
}
```

## What the Worker checks

- `alg` is `RS256`, signature valid for a current Google `securetoken` key (keys cached per their
  `Cache-Control`; unknown `kid` forces a refetch)
- `aud` = project id, `iss` = `https://securetoken.google.com/<project id>`
- `exp` in the future, `iat` / `auth_time` not in the future (5-minute clock skew allowed)
- `sub` non-empty (that is the uid used for rate limiting)

Signed-out users: with `"required"` they get `401`. Every AI feature in the web app is behind the
sign-in gate already, so this only affects scripts and old app versions.

Rate limit: per signed-in uid only. Requests without a token (the iOS app today) are not limited
by IP address — a class on one school network shares one address and would lock itself out.

## Not covered by this draft

- **Per-endpoint limits.** Whisper transcription (`/api/listening/transcribe`, uploads up to the
  Worker limit) is far more expensive than a text prompt; it may deserve its own, lower limit
  (a second rate-limit binding keyed `uid:<id>:transcribe`).
- **Request size limits** on prompts.
- **App Check** (proves the request comes from your real app, not just a signed-in user). Worth
  adding later; it builds on the same header pattern.
