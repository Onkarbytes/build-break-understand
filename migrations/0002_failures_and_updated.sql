-- Failure ledger and mission board (2026-12-01).
-- Apply with: npm run db:migrate:local   (local dev)   or   npm run db:migrate:remote   (production)
--
-- failures: what broke in this post's work, as a JSON array of
--   { "what": "...", "why": "...", "fix": "...", "status": "fixed" | "broke" | "unsolved", "area": "...", "t": "1:42" }
--   /failures lists them from every published post. `t` is an optional moment in the post's featured video.
-- updated: the day a project or research note last changed in a way readers should know about (YYYY-MM-DD).
--   The mission board shows it and fades a mission's signal as it ages. Empty means "use the post date".
-- Adding columns with defaults keeps every existing post as it is.

ALTER TABLE posts ADD COLUMN failures TEXT NOT NULL DEFAULT '[]'
  CHECK (json_valid(failures) AND json_type(failures) = 'array' AND length(failures) <= 40000);

ALTER TABLE posts ADD COLUMN updated TEXT NOT NULL DEFAULT ''
  CHECK (updated = '' OR updated GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]');
