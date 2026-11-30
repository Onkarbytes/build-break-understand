-- BBU Studio content store (Cloudflare D1 / SQLite).
-- Apply with: npm run db:migrate:local   (local dev)   or   npm run db:migrate:remote   (production)
-- Text only: post bodies are Markdown, videos are links to YouTube or Instagram. No uploaded files live here.
-- D1 always enforces foreign keys, so deleting a post deletes its video rows.

CREATE TABLE posts (
  id          INTEGER PRIMARY KEY,
  kind        TEXT    NOT NULL CHECK (kind IN ('journal', 'projects', 'research')),
  slug        TEXT    NOT NULL CHECK (length(slug) BETWEEN 1 AND 120 AND slug NOT GLOB '*[^a-z0-9-]*'),
  title       TEXT    NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  date        TEXT    NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  summary     TEXT    NOT NULL DEFAULT '' CHECK (length(summary) <= 500),
  status      TEXT    NOT NULL DEFAULT '' CHECK (status IN ('', 'idea', 'building', 'shipped', 'paused', 'question', 'investigating', 'concluded')),
  discipline  TEXT    NOT NULL DEFAULT '' CHECK (length(discipline) <= 60),
  tags        TEXT    NOT NULL DEFAULT '[]' CHECK (json_valid(tags) AND json_type(tags) = 'array'),
  cover       TEXT    NOT NULL DEFAULT '' CHECK (cover = '' OR cover LIKE 'https://%' OR cover LIKE '/%'),
  links       TEXT    NOT NULL DEFAULT '[]' CHECK (json_valid(links) AND json_type(links) = 'array'),
  body        TEXT    NOT NULL DEFAULT '' CHECK (length(body) <= 200000),
  draft       INTEGER NOT NULL DEFAULT 1 CHECK (draft IN (0, 1)),
  created_at  INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  UNIQUE (kind, slug)
);

-- Public lists: published posts of one kind, newest first.
CREATE INDEX posts_public ON posts (kind, draft, date DESC);
-- Studio lists: everything, most recently edited first.
CREATE INDEX posts_edited ON posts (updated_at DESC);

-- Every YouTube / Instagram video a post uses: the featured one (shown at the top) and any linked
-- on their own line in the body. Rebuilt from the post on every save, in the same transaction.
CREATE TABLE videos (
  id        INTEGER PRIMARY KEY,
  post_id   INTEGER NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  platform  TEXT    NOT NULL CHECK (platform IN ('youtube', 'instagram')),
  video_id  TEXT    NOT NULL CHECK (length(video_id) BETWEEN 1 AND 64 AND video_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  format    TEXT    NOT NULL DEFAULT '' CHECK (format IN ('', 'short', 'p', 'reel', 'tv')),
  url       TEXT    NOT NULL CHECK (url LIKE 'https://www.youtube.com/%' OR url LIKE 'https://www.instagram.com/%'),
  featured  INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  position  INTEGER NOT NULL DEFAULT 0,
  UNIQUE (post_id, platform, video_id)
);

CREATE INDEX videos_post ON videos (post_id, position);
-- At most one featured video per post.
CREATE UNIQUE INDEX videos_one_featured ON videos (post_id) WHERE featured = 1;
