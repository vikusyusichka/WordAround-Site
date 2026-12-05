-- AI usage counts for the Worker (D1 database `wordaround-usage`, binding USAGE_DB).
-- One row per day, person and kind of AI request; only counts, never content.
-- Apply with: wrangler d1 execute wordaround-usage --remote --file usage.sql
CREATE TABLE IF NOT EXISTS ai_usage (
  day   TEXT    NOT NULL,           -- UTC date, YYYY-MM-DD
  uid   TEXT    NOT NULL,           -- Firebase uid; '-' for a request without a sign-in (iOS today)
  kind  TEXT    NOT NULL,           -- the `task` of a prompt request, or the endpoint's name
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, uid, kind)
) WITHOUT ROWID;                    -- the key is the table: one row written per count
