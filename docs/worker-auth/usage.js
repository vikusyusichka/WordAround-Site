/**
 * WordAround Worker — counts AI requests per person and day in D1.
 *
 * Counts only, never content: (day, uid, kind) → count, in the table from
 * usage.sql. It blocks nothing yet; the numbers are there to set fair limits,
 * and the same table is what limits will be checked against later.
 *
 * Never in the way of an answer: the count is written after the response, in
 * waitUntil, and any failure (no binding, D1 down, daily D1 limit reached) is
 * logged and dropped.
 *
 * Binding (wrangler.toml):
 *   [[d1_databases]]
 *   binding = "USAGE_DB"
 *   database_name = "wordaround-usage"
 *   database_id = "<from `wrangler d1 create wordaround-usage`>"
 */

/** Endpoints with their own path; every other path is the prompt proxy. */
const ENDPOINT_KINDS = {
  "/api/describe-picture/random-image": "describe_picture_image",
  "/api/speech/azure-token": "azure_speech_token",
  "/api/shadowing/phrases": "shadowing_phrases",
  "/api/pronunciation/content": "pronunciation_content",
  "/api/speaking/topic": "speaking_topic",
  "/api/listening/transcribe": "listening_transcribe",
};

/* The prompt proxy's `task` comes from the client: keep it to a short plain
   name, so the table cannot be filled with junk keys. */
const TASK_PATTERN = /^[a-z0-9_]{1,40}$/;

/* Rows older than this are dropped now and then (see recordUsage). */
const KEEP_DAYS = 120;

/**
 * What kind of AI request this is. Reads the JSON body of a prompt request
 * from a clone, so the endpoint still gets the original.
 */
export const usageKind = async (request) => {
  const { pathname } = new URL(request.url);
  const endpoint = ENDPOINT_KINDS[pathname];
  if (endpoint) return endpoint;
  try {
    const body = await request.clone().json();
    const task = typeof body?.task === "string" ? body.task.trim() : "";
    if (!task) return "analysis_default";
    return TASK_PATTERN.test(task) ? task : "other";
  } catch {
    return "unreadable";
  }
};

/** UTC date of `now` as YYYY-MM-DD. */
export const usageDay = (now) => new Date(now).toISOString().slice(0, 10);

/**
 * Adds one to today's count for (uid, kind). `uid` null = no sign-in.
 * Roughly one call in `cleanupEvery` also drops rows past KEEP_DAYS.
 */
export const recordUsage = async (db, { uid, kind, now, random = Math.random, cleanupEvery = 200 }) => {
  const day = usageDay(now);
  await db
    .prepare(
      "INSERT INTO ai_usage (day, uid, kind, count) VALUES (?1, ?2, ?3, 1) " +
        "ON CONFLICT (day, uid, kind) DO UPDATE SET count = count + 1",
    )
    .bind(day, uid ?? "-", kind)
    .run();
  if (random() < 1 / cleanupEvery) {
    const oldest = usageDay(now - KEEP_DAYS * 86_400_000);
    await db.prepare("DELETE FROM ai_usage WHERE day < ?1").bind(oldest).run();
  }
};
