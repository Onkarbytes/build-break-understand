# Build. Break. Understand.

An independent engineering journey. This is the BBU website, rebuilt from scratch.

## Stack

- **Next.js 16** (App Router) + **TypeScript**
- **React Three Fiber** + **three.js** for the 3D landing; **drei** is installed for upcoming work
- **@react-three/postprocessing** for bloom, vignette and the impact jolt
- **marked** + **sanitize-html** turn the Markdown stored in **Cloudflare D1** into the project, research and journal pages; **BBU Studio** (`/admin`, Tiptap editor) writes them
- **Lenis** for smooth scrolling
- No backend yet. Publishing comes later.

## Run it locally

Requires Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000 and scroll slowly.

Other scripts: `npm run build` (production build), `npm start` (serve the build), `npm run typecheck`.

## The landing page

A scroll-driven film in four beats:

1. **Opening shot**: a stylised low-poly planet you can drag to spin. The probe orbits it, and a ground station holds an uplink while it has line of sight.
2. **Build**: the camera dives into orbit. The solid probe turns into a blueprint and 76,000 particles launch from the planet's surface to assemble it, module by module.
3. **Break**: an orbital debris strike splits the probe into ~270 rigid shards with simple physics. Swipe to push them, click to strike.
4. **Understand**: the shards return as an exploded view. Each module is a door into a section of the site.

| Module | Section |
| --- | --- |
| Bus | About |
| Propulsion | Projects |
| Instrument boom | Research |
| Solar arrays | Journal |
| RTG power core | Prometheus (upcoming) |
| High-gain antenna | Contact |

## Module pages

Each probe module opens its own page. Pick a module in the exploded view and press **Enter**: the camera pushes into that part, a blue bloom grows from it, and the page opens out of the same point. "Orbit" in the page nav (or "Return to orbit" in the footer) goes back to the exploded view without the preloader.

| Page | Signature interaction |
| --- | --- |
| `/about` | The 3D bus turns to present the face for each discipline |
| `/projects` | The engine on a test stand. Hold to fire a live plume. |
| `/research` | The sensor head reads out a glowing trace you tune with the cursor |
| `/journal` | A solar-array wing where every cell is a day; lit cells are entries |
| `/prometheus` | The RTG core warms as the cursor gets close (upcoming) |
| `/contact` | The high-gain dish tracks the cursor and locks a beam onto a channel |

Every module page renders the same solid parts as the landing (`src/lib/probeParts.ts`), lit by the same kind of studio environment. Canvases only render while on screen.
| anything else | "Lost signal." 404 with live static |

## Site-wide toys (every page)

Mounted once in the root layout (`src/components/overlay`), opened by window events from `src/lib/overlay.ts`. None of them adds WebGL.

- **Break this page** (footer button, or `break` in the console): an impact cracks the screen and every visible element becomes a rigid body (gravity, walls, box collisions). Drag to throw a part, click empty space to strike. **Understand** flies everything home and draws the page as an exploded blueprint: each part outlined and labelled with its element, typeface, size and colour token, plus a legend. **Rebuild** (or Esc) restores every inline style. Reduced motion goes straight to the blueprint.
- **Ground control console** (press `/`, the `>_` button in the nav, or the footer): `ls`, `open <module>`, `cat`, `orbit`, `latest`, `search`, `ping` (a real round trip to `/api/ping`), `status`, `git log` (the build's own commits, read at build time in `next.config.ts`), `whoami`, `eggs`, `patch`, `break`, plus a few unlisted ones.
- **Mission patch**: a canvas crew patch drawn from what this browser has done here (modules visited are built onto the probe, eggs found are stars). Download as PNG. Stored only in localStorage.
- **Easter eggs** live in `src/lib/eggs.ts` (six now; two work on every page) and toast from the overlay.

`/api/entries` is the public index the console reads (published posts only, no bodies).

## Posting (projects, research notes, journal entries)

Posts live in a **Cloudflare D1** database (SQLite at the edge) and are written in **BBU Studio** at `/admin`. Full setup, schema and security notes: [docs/cms-cloudflare.md](docs/cms-cloudflare.md). To put the site live from scratch, follow [docs/DEPLOY.md](docs/DEPLOY.md).

1. Once: `npm install`, then `npm run db:migrate:local` creates the local database in `.wrangler/state`. `npm run db:import` copies the old Markdown posts from `content/` into it.
2. `npm run dev`, then open http://localhost:3000/admin. There's no sign-in under `npm run dev` (it only listens on this computer; `npm run dev:lan` opens it to your network for phone testing, without the admin lock, so use it on a network you trust).
3. **Overview** shows drafts in progress and each section. **Posts** lists everything, with search, filters and sorting.
4. **New post** creates a draft. The editor autosaves. Type `/` for headings, lists, code, images and video, or paste a YouTube or Instagram link to embed it. Images are added by link (a file in `public/posts/` or an https address): Studio stores text only. **Side by side** shows the real post page next to the editor, drafts included.
5. The settings panel holds the date, address, status and discipline, tags, cover image, featured video, links, and a link-preview card.
6. **Publish** makes the post public straight away (pages read D1 on each request). No commit or rebuild needed.

Every post ends with a "Challenge this" strip linking to where people can respond (the post's YouTube, Instagram or GitHub, or BBU's channels). There are no on-site comments yet. The RSS feed is at `/feed.xml`: set `NEXT_PUBLIC_SITE_URL` to the live address so its links are absolute.

**Security, in short:** Cloudflare Access guards `/admin/*` and `/api/admin/*` at the edge, and every admin page and API handler verifies the Access JWT again (`src/lib/studio/access.ts`), with an email allow-list. Every write is validated with zod, every query is parameterised, post HTML is sanitised before it renders, and strict security headers (CSP and friends) are set in `next.config.ts`. `npm test` runs the security tests.

Studio code: `src/app/admin`, `src/app/api/admin`, `src/components/studio`, `src/lib/studio`, `src/lib/db`. Schema: `migrations/`.

## Brand

- Monogram: `src/components/BbuMark.tsx` (traced from the BBU profile artwork), also `public/bbu-mark.svg` and the favicon `src/app/icon.svg`.
- Colours: Obsidian `#111315`, Bone `#E9E7E0`, Graphite `#777D80`, Signal blue `#1F6BFF` (the monogram's accent stroke). CSS tokens live in `globals.css`; WebGL colours in `src/lib/brand.ts`.

## Where things live

```
src/
  app/                      layout, global styles, home page, 404
    (lab)/                  module pages: about, projects, research, journal, prometheus, contact
                            (+ [slug] pages for entries) and lab.css
  components/lab/
    Shell.tsx               page nav, fly-in wipe, magnetic controls, scroll reveals
    ModuleHeader.tsx        module title block with previous/next module
    Signatures.tsx          the per-page interactions: a 3D stage plus a thin HUD and the DOM controls
    stage/                  the 3D module scenes (no SSR). Stage.tsx = shared canvas, studio light, bloom, pointer;
                            useProbePart.tsx renders one probe module with the landing's materials;
                            BusScene, EngineScene, BoomScene, ArrayScene, RtgScene, DishScene
    Entries.tsx             entry lists, empty states, entry article
  components/landing/
    Landing.tsx             DOM overlay (preloader, pill nav, HUD, act copy, labels, panel, cursor) + the Canvas
    After.tsx               content below the probe: telemetry ribbon, ink-fill manifesto, word stack,
                            scroll-drawn trajectory through the disciplines, transmission-log FAQ, sign-off
    state.ts                shared per-frame state (kept outside React for 60 fps)
    scene/
      Director.tsx          scroll progress, orbit, camera move, sun swing + lights, HUD updates (?debug exposes state)
      Studio.tsx            procedural reflection environment (Lightformers, nothing downloaded)
      Planet.tsx            terrain, ocean, trees, clouds, city lights, atmosphere + haze, ground station, orbit
      ProbeModel.tsx        detailed PBR probe (gold MLI, solar cells, truss boom, RTG...) + blueprint hand-over
      ProbeParticles.tsx    particle shader, shard physics, labels
      Stars.tsx             deep field
      Effects.tsx           post-processing
  lib/
    planet.ts               procedural terrain, biomes, city lights, orbit geometry
    textures.ts             canvas-drawn textures: solar cells, foil crinkle normals, heat tint, radiator
    probe.ts                probe modules, particle sampling, shards
    probeParts.ts           solid probe geometry + PBR materials, per module (landing and module pages)
    content.ts              published posts for the public pages (from D1)
    render.ts, sanitize.ts  Markdown -> sanitised HTML, video embeds
    db/                     D1 binding + every SQL query (parameterised)
    studio/                 Studio model, zod schemas, Access JWT check, admin route wrapper
migrations/                 D1 schema (posts, videos)
content/                    the old Markdown posts, kept for `npm run db:import`
docs/
  landing-prototype.html    the single-file prototype this was ported from
```

## Ground rules

- No invented projects, metrics, research or achievements. Upcoming work is labelled as upcoming.
- 3D has to represent a real system, not decoration.
- The previous Copilot build in `D:\githubcopilot` is reference only.
