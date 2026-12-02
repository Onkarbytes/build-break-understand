# BBU Studio on Cloudflare: D1, Access and hardening

Studio is BBU's own CMS. It stores text only: Markdown posts for the journal, projects and research, plus links to
YouTube and Instagram videos. No uploaded files are stored anywhere.

## How it fits together

```
reader ──► Cloudflare edge ──► Worker (Next.js via OpenNext) ──► D1 (posts, videos)
                │
                └─ Cloudflare Access (Zero Trust) in front of /admin/* and /api/admin/*
                     └─ adds a signed JWT (Cf-Access-Jwt-Assertion) to every request it lets through
```

| Layer | What it does | Where |
| --- | --- | --- |
| Access at the edge | Only your email can reach `/admin/*` and `/api/admin/*` | Zero Trust dashboard |
| JWT check in the app | Every admin page and API handler verifies the Access JWT again, plus an email allow-list | `src/lib/studio/access.ts` |
| Same-origin check | Writes from other sites are refused (CSRF) | `src/lib/studio/http.ts` |
| zod validation | Every payload and URL parameter is parsed; unknown keys, bad URLs and oversize fields are refused | `src/lib/studio/schema.ts` |
| Parameterised SQL | Every query uses `prepare(...).bind(...)`. Nothing is concatenated | `src/lib/db/posts.ts` |
| Table CHECKs | The database repeats the key rules (kinds, slugs, dates, URL schemes, sizes) | `migrations/0001_posts_and_videos.sql` |
| Sanitised HTML | Post HTML goes through an allow-list sanitiser before it renders | `src/lib/render.ts`, `src/lib/sanitize.ts` |
| Security headers | CSP, X-Frame-Options, Referrer-Policy, HSTS and more | `next.config.ts` |

## Schema

`migrations/0001_posts_and_videos.sql` creates:

- **posts**: `kind` (journal, projects, research), `slug` (unique per kind), `title`, `date` (YYYY-MM-DD), `summary`,
  `status`, `discipline`, `tags` (JSON array), `cover` (https URL or site path), `links` (JSON array of `{label, url}`),
  `body` (Markdown, up to 200,000 characters), `draft` (0 or 1), `created_at` and `updated_at` (ms since epoch).
- **videos**: every YouTube or Instagram video a post uses: the featured one (`featured = 1`, at most one per post)
  and every one linked on its own line in the body. It is rebuilt from the post on each save, in the same transaction.
  Deleting a post deletes its videos (D1 always enforces foreign keys).

`migrations/0002_failures_and_updated.sql` adds two columns to **posts**:

- `failures`: a JSON array of `{what, why, fix, status, area, t}` (status `fixed`, `broke` or `unsolved`; `t` an
  optional moment in the featured video, like `4:12`). `/failures`, the mission board and the console read it.
- `updated`: the day a post last changed in a way readers should know about (YYYY-MM-DD, or empty for the post date).
  The mission board fades a mission's signal as it ages.

Run `npm run db:migrate:remote` (or `npm run db:import:remote`, which applies migrations first) before the code that
reads these columns goes live, or the pages that list posts fail with "no such column".

Add later changes as new numbered files in `migrations/` (`npx wrangler d1 migrations create bbu <name>`). Never edit
a migration that has already run.

## Local development

```sh
npm install
npm run db:migrate:local      # creates .wrangler/state/... (git ignores it)
npm run db:import             # adds or updates the Markdown posts in content/ (see content/README.md)
npm run dev                   # http://localhost:3000/admin, no sign-in in development
npm test                      # security tests: XSS payloads, zod rules, JWT checks, CSRF
npm run preview               # the real Worker build at http://localhost:8787 (Linux/macOS/WSL; not plain Windows)
```

The admin bypass applies only when `NODE_ENV` is exactly `development`, which is what `next dev` sets. Next.js
replaces `NODE_ENV` at build time, so the bypass doesn't exist in a production build. `npm run preview` is a
production build, so `/admin` shows "Studio is locked" there unless you put real Access values in `.dev.vars`.
`npm run dev` listens on this computer only. `npm run dev:lan` opens it to your network (for phone testing), and
then anyone on that network can use the unlocked dev Studio, so only use it on a network you trust.

## Going live (all free tier)

The full click-by-click guide is [DEPLOY.md](DEPLOY.md). In short:

1. `npx wrangler login`, then `npx wrangler d1 create bbu` and paste the `database_id` into `wrangler.jsonc`.
2. `npm run db:migrate:remote`, then optionally `npm run db:import:remote`.
3. Merge into `main` on GitHub and connect the repo in Workers & Pages (Workers Builds): build command
   `npx opennextjs-cloudflare build`, deploy command `npx opennextjs-cloudflare deploy`, build variable
   `NEXT_PUBLIC_SITE_URL`. The OpenNext build fails on Windows (symlink EPERM), so let Cloudflare build on Linux.
4. Zero Trust > Access controls > Applications > Self-hosted: one application covering both
   `<site>/admin` and `<site>/api/admin`, Allow only your email. Copy its AUD tag and your team domain.
5. `npx wrangler secret put` for `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD` and `ADMIN_EMAILS`.
   If any of the three is missing or malformed, Studio stays locked (it fails closed).

The site runs on the free `bbu.<subdomain>.workers.dev` address. Preview URLs are off, so there is no second,
unguarded copy. An own domain is optional and can be added later.

## Decisions and trade-offs

- **sanitize-html instead of isomorphic-dompurify.** isomorphic-dompurify was tried first. On the server it runs
  DOMPurify on jsdom, and jsdom fails to load in the Workers runtime (`Failed to load external module jsdom`) and
  pushed the Worker to 3.6 MB gzipped, over the 3 MB free-plan limit. sanitize-html (htmlparser2) runs in Workers;
  the Worker is now about 2.4 MB gzipped. The allow-list is in `src/lib/sanitize.ts` and is covered by `npm test`.
- **CSP keeps `'unsafe-inline'` for scripts.** Next.js streams page data in inline scripts. A nonce-based CSP
  removes this, but it makes every page (the 3D landing too) render per request. Since post HTML is sanitised, an
  attacker can't inject an inline script in the first place. Revisit if you ever accept content from other people.
- **X-Frame-Options is SAMEORIGIN, not DENY,** and `frame-ancestors 'self'`, because Studio's side-by-side preview
  frames the site itself. Other sites still can't frame it.
- **Referrer-Policy is `strict-origin-when-cross-origin`.** YouTube's embedded player refuses to load without a
  referrer, so `no-referrer` would break embeds. Only your origin is sent, never the page path.
- **No COEP header.** `require-corp` would block the YouTube and Instagram iframes.
- **OpenNext adapter.** Cloudflare now suggests vinext for new Next.js projects. OpenNext runs the real Next.js
  build, which is the safer bet for this existing site. Only `src/lib/db/client.ts` knows how bindings are reached,
  so switching later is a small change.
- **Media uploads are gone.** Images are added by link (a file in `public/posts/` or an https URL). If you want
  uploads later, R2 has a free tier (10 GB) and would sit behind the same `/api/admin` checks.
- **Pages read D1 on every request** (no ISR cache), so publishing is instant. The RSS feed sends a 5-minute cache
  header so feed readers don't hammer the database.

## Audit results (2026-11-30)

- No secret uses a `NEXT_PUBLIC_` name. The only one is `NEXT_PUBLIC_SITE_URL`, which is public on purpose.
  The built client JavaScript contains no Access settings, emails or SQL.
- `.env`, `.env.*` (except `.env.example`), `.dev.vars`, `.wrangler/`, `.open-next/` and generated SQL are git-ignored.
  No secret appears anywhere in the git history.
- The old `STUDIO_PASSWORD` sign-in is removed; Access replaces it.
