# Content

Every post on the site is a Markdown file in this folder: `journal/`, `projects/` or `research/`. The site reads
posts from Cloudflare D1, so a file is published by importing it:

```sh
npm run db:import:remote   # production: applies any new migrations, then adds or updates every post
npm run db:import          # the same against the local database, for `npm run dev`
```

The import is safe to run again and again. A new file adds a post, an edited file updates its post (same folder and
address), and an unchanged file changes nothing. The Markdown wins over edits made in Studio. Deleting a file does
not delete its post. Start from a template in `_templates/` and keep `draft: true` until it's ready.

## Front matter

| Field | What it does |
| --- | --- |
| `title`, `date`, `summary` | The basics. `date` is YYYY-MM-DD. |
| `tags` | A list, e.g. `[break-log, web]`. Failures in posts tagged `web` count against the site's own mission. |
| `status` | Projects: `idea`, `building`, `shipped`, `paused`. Research: `question`, `investigating`, `concluded`. |
| `discipline` | One line, shown on cards and on the mission board. |
| `cover`, `links` | A cover image (a file in `public/posts/` or an https URL) and outside links (`Label \| https://...`). |
| `video` | A YouTube or Instagram link. A YouTube video gets the flight recorder (see below). |
| `updated` | The day a project or research note last changed in a way readers should know about (YYYY-MM-DD). The mission board fades a mission's signal as this gets old. Leave it out to use `date`. |
| `failures` | What broke. Every published failure lands in the failure ledger at `/failures`. |
| `draft` | `true` keeps the post off the site. |

A failure looks like this. `status` is `fixed`, `broke` (still broken) or `unsolved` (broken, cause unknown). `fix`
can stay empty while it's open. `t` is optional: the moment it happens in the post's YouTube video.

```yaml
failures:
  - what: "What broke, in one line"
    why: "Why it broke, as far as you know."
    fix: "What changed. Leave it empty while it's still broken."
    status: broke
    area: Performance
    t: "4:12"
```

Failures are numbered F-001, F-002... oldest first, so a number never changes once it's published.

## Video logs

In a post with a YouTube `video`, every line of the body that starts with a timestamp (`1:42`, `01:42`, `1:02:03`,
written the way YouTube chapters are) becomes a mark on the recorder's tape and a button that jumps the video there.
Failures with a `t` show on the tape as cracks. `_templates/video-log.md` has the shape. Posts with a video are
listed at `/videos`. The player loads from YouTube only when someone presses play.

## Where things show up

- `/failures`: every failure from every published post, filterable by status and area.
- `/missions`: projects and research placed by how recently they were updated, with an RSS feed at `/missions/feed.xml`.
- `/videos`: posts with a video.
- "Challenge this" (any post, failure or selected sentence) opens a prefilled discussion in the repo's GitHub
  Discussions, Q&A category. Nothing is stored on the site.
- Reading mode (footer toggle, `/read`, or `?read=1`) shows the site as line drawings, without WebGL.
