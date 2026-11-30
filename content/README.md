# Content (legacy Markdown)

Posts now live in Cloudflare D1 and are written in BBU Studio at `/admin` (see `docs/cms-cloudflare.md`).

The Markdown files here are the posts written before the move. `npm run db:import` copies them into the local
database (`npm run db:import:remote` for production). It skips posts that already exist, so it's safe to run twice.
The site no longer reads this folder.
