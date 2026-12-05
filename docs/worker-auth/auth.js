/**
 * WordAround Worker — sign-in check, rate limit and CORS, as one wrapper.
 *
 * DRAFT for the Worker in the iOS repo (cloudflare/wordaround-gemini-proxy).
 * Copy this file to src/auth.js there and wrap the existing handler — see
 * docs/worker-auth/README.md in the web repo for the two-line hook-up and the
 * rollout order. It does not touch any endpoint's own logic.
 *
 * What it does, per request:
 *   1. CORS: answers preflight itself and allows the `Authorization` header.
 *      With ALLOWED_ORIGINS set, only those browser origins are allowed;
 *      requests without an Origin (the iOS app) are unaffected by CORS.
 *   2. Sign-in: reads `Authorization: Bearer <Firebase ID token>` and verifies
 *      it against Google's public keys (no Admin SDK, no secret needed).
 *        AUTH_MODE = "off"       → no check (today's behaviour)
 *        AUTH_MODE = "optional"  → verify when present, reject a BAD token,
 *                                  let a missing one through (rollout phase)
 *        AUTH_MODE = "required"  → missing or bad token → 401
 *   3. Rate limit: per uid, for signed-in requests only. Uses the Workers
 *      Rate Limiting binding `AI_LIMITER` when configured; without it, falls
 *      back to a best-effort in-memory counter (per isolate, so leaky — the
 *      binding is the real limit).
 *   4. Usage: with the D1 binding `USAGE_DB`, each successful request adds
 *      one to today's count for (uid, kind) — see usage.js. Counts only.
 *
 * Vars (wrangler.toml [vars], not secrets — none of these are secret):
 *   FIREBASE_PROJECT_ID   e.g. "wordaround-97f86"   (required unless AUTH_MODE=off)
 *   AUTH_MODE             "off" | "optional" | "required"   (default "off")
 *   ALLOWED_ORIGINS       comma list, e.g. "https://wordaround-site.pages.dev,https://*.wordaround-site.pages.dev,http://localhost:*"
 *                         (unset = "*", today's behaviour)
 *   RATE_LIMIT_PER_MINUTE fallback limit when there is no AI_LIMITER binding (default 30)
 */

import { recordUsage, usageKind } from "./usage.js";

const GOOGLE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

/* Firebase allows a little clock skew; so do we. */
const CLOCK_SKEW_SECONDS = 300;

// MARK: - Wrapper

/**
 * Wraps the Worker's existing `{ fetch(request, env, ctx) }` object.
 * `deps` is a test seam (fetchJwks, now).
 */
export const withAuth = (app, deps = {}) => ({
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: cors ? 204 : 403, headers: cors ?? {} });
    }
    /* A browser origin that is not on the list gets no CORS headers, so the
       browser blocks the response; the request is refused here too so it
       never costs a provider call. */
    if (!cors) return json({ error: "Origin not allowed." }, 403, {});

    const auth = await authenticate(request, env, deps);
    if (auth.status !== "ok") {
      return json({ error: auth.message }, 401, cors);
    }

    /* Per signed-in person only. A request without a sign-in (today's iOS
       app) is not limited by address: a class on one school network shares
       one, and would lock itself out. In "required" mode every request that
       gets this far has a uid. */
    if (auth.uid && !(await allowRequest(`uid:${auth.uid}`, env, deps))) {
      return json({ error: "Too many requests. Please try again in a minute." }, 429, cors);
    }

    /* Read before the endpoint consumes the request; counted only once it
       answered successfully. */
    const kind = env.USAGE_DB && request.method === "POST" ? await usageKind(request) : null;
    const response = await app.fetch(request, env, ctx);
    if (kind && response.ok) {
      const write = recordUsage(env.USAGE_DB, {
        uid: auth.uid,
        kind,
        now: (deps.now ?? Date.now)(),
      }).catch((error) =>
        console.warn("usage not recorded:", error instanceof Error ? error.message : String(error)),
      );
      /* After the response, so counting never slows or breaks an answer. */
      if (ctx?.waitUntil) ctx.waitUntil(write);
      else await write;
    }
    /* Re-wrap so the headers are mutable, then put the request's CORS
       headers over whatever the endpoint set. */
    const out = new Response(response.body, response);
    for (const [name, value] of Object.entries(cors)) out.headers.set(name, value);
    return out;
  },
});

// MARK: - CORS

/** The CORS headers for this request, or null when its Origin is not allowed. */
export const corsHeaders = (request, env) => {
  const base = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "600",
  };
  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.length === 0) return { ...base, "Access-Control-Allow-Origin": "*" };

  const origin = request.headers.get("Origin");
  /* No Origin = not a cross-origin browser request (iOS, curl). CORS does not
     apply; the sign-in check is what protects these. */
  if (!origin) return { ...base, Vary: "Origin" };
  if (!allowed.some((entry) => originMatches(origin, entry))) return null;
  return { ...base, "Access-Control-Allow-Origin": origin, Vary: "Origin" };
};

/* Exact match; `https://*.example.dev` for any one-or-more-label subdomain
   (Cloudflare Pages preview deploys live at <hash>.<project>.pages.dev); or
   `http://localhost:*` for any port (the dev server takes the next free one). */
const originMatches = (origin, entry) => {
  if (origin === entry) return true;
  const anyPort = /^(https?:\/\/[^/:*]+):\*$/.exec(entry);
  if (anyPort) return new RegExp(`^${escapeRegExp(anyPort[1])}:\\d{1,5}$`).test(origin);
  const wildcard = /^(https?):\/\/\*\.(.+)$/.exec(entry);
  if (!wildcard) return false;
  const [, scheme, suffix] = wildcard;
  return origin.startsWith(`${scheme}://`) && origin.endsWith(`.${suffix}`);
};

// MARK: - Sign-in

/**
 * @returns {Promise<{status:"ok", uid:string|null} | {status:"denied", message:string}>}
 */
export const authenticate = async (request, env, deps = {}) => {
  const mode = env.AUTH_MODE ?? "off";
  if (mode === "off") return { status: "ok", uid: null };

  const header = request.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    return mode === "required"
      ? { status: "denied", message: "Sign in to use this feature." }
      : { status: "ok", uid: null };
  }

  try {
    const uid = await verifyFirebaseIdToken(match[1], env.FIREBASE_PROJECT_ID, deps);
    return { status: "ok", uid };
  } catch (error) {
    /* A token that is present but wrong is rejected even in "optional" mode:
       a real app never sends one, so this is either an expired token (the
       client refreshes and retries) or someone probing. */
    console.warn("auth rejected:", error instanceof Error ? error.message : String(error));
    return { status: "denied", message: "Your sign-in has expired. Please sign in again." };
  }
};

/** Verifies a Firebase ID token and returns its uid. Throws on anything wrong. */
export const verifyFirebaseIdToken = async (token, projectId, deps = {}) => {
  if (!projectId) throw new Error("FIREBASE_PROJECT_ID is not set");
  const now = Math.floor((deps.now ?? Date.now)() / 1000);

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("malformed token");
  const [rawHeader, rawPayload, rawSignature] = parts;
  const header = JSON.parse(decodeText(rawHeader));
  const payload = JSON.parse(decodeText(rawPayload));

  if (header.alg !== "RS256") throw new Error("unexpected alg");
  if (typeof header.kid !== "string") throw new Error("missing kid");
  if (payload.aud !== projectId) throw new Error("wrong audience");
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error("wrong issuer");
  if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error("bad subject");
  }
  if (typeof payload.exp !== "number" || payload.exp + CLOCK_SKEW_SECONDS < now) {
    throw new Error("token expired");
  }
  if (typeof payload.iat !== "number" || payload.iat - CLOCK_SKEW_SECONDS > now) {
    throw new Error("issued in the future");
  }
  if (typeof payload.auth_time === "number" && payload.auth_time - CLOCK_SKEW_SECONDS > now) {
    throw new Error("auth_time in the future");
  }

  const key = await publicKeyFor(header.kid, deps);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlToBytes(rawSignature),
    new TextEncoder().encode(`${rawHeader}.${rawPayload}`),
  );
  if (!valid) throw new Error("bad signature");
  return payload.sub;
};

/* Google rotates these keys every few hours and says how long to cache them.
   Cached per isolate; a kid we have not seen forces one refetch. */
let jwksCache = { keys: new Map(), expiresAt: 0 };

/** Test seam. */
export const __resetJwksCache = () => {
  jwksCache = { keys: new Map(), expiresAt: 0 };
};

const publicKeyFor = async (kid, deps) => {
  const now = (deps.now ?? Date.now)();
  if (now >= jwksCache.expiresAt || !jwksCache.keys.has(kid)) {
    const { jwks, maxAgeSeconds } = await (deps.fetchJwks ?? fetchGoogleJwks)();
    const keys = new Map();
    for (const jwk of jwks.keys ?? []) {
      if (jwk.kty !== "RSA" || typeof jwk.kid !== "string") continue;
      keys.set(
        jwk.kid,
        await crypto.subtle.importKey(
          "jwk",
          { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
          { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
          false,
          ["verify"],
        ),
      );
    }
    jwksCache = { keys, expiresAt: now + maxAgeSeconds * 1000 };
  }
  const key = jwksCache.keys.get(kid);
  if (!key) throw new Error("unknown signing key");
  return key;
};

const fetchGoogleJwks = async () => {
  const response = await fetch(GOOGLE_JWKS_URL);
  if (!response.ok) throw new Error(`JWKS fetch failed: ${response.status}`);
  const maxAge = /max-age=(\d+)/.exec(response.headers.get("Cache-Control") ?? "");
  return { jwks: await response.json(), maxAgeSeconds: maxAge ? Number(maxAge[1]) : 3600 };
};

// MARK: - Rate limit

const fallbackCounters = new Map();

const allowRequest = async (key, env, deps) => {
  if (env.AI_LIMITER) {
    const { success } = await env.AI_LIMITER.limit({ key });
    return success;
  }
  /* Best effort only: each isolate counts on its own. */
  const limit = Number(env.RATE_LIMIT_PER_MINUTE ?? 30);
  const minute = Math.floor((deps.now ?? Date.now)() / 60_000);
  const entry = fallbackCounters.get(key);
  if (!entry || entry.minute !== minute) {
    if (fallbackCounters.size > 10_000) fallbackCounters.clear();
    fallbackCounters.set(key, { minute, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
};

/** Test seam. */
export const __resetRateLimit = () => fallbackCounters.clear();

// MARK: - Helpers

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const json = (body, status, headers) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

const base64UrlToBytes = (value) => {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(base64);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
};

const decodeText = (value) => new TextDecoder().decode(base64UrlToBytes(value));
