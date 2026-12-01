# Share card source

`src/app/opengraph-image.png` is the link-preview image for every page. It's a static file on purpose: generating it
at runtime pulls Next's image renderer (about 1.4 MB of WebAssembly) into the Cloudflare Worker, which pushed the
Worker past the free plan's 3 MB limit.

To change it: move `opengraph-image.tsx` from this folder back to `src/app/` (and delete `src/app/opengraph-image.png`),
edit it, run `npx next build`, copy `.next/server/app/opengraph-image.body` to `src/app/opengraph-image.png`, then move
the `.tsx` back here.
