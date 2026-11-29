# Build. Break. Understand.

An independent engineering journey. This is the BBU website, rebuilt from scratch.

## Stack

- **Next.js 16** (App Router) + **TypeScript**
- **React Three Fiber** + **three.js** for the 3D landing; **drei** is installed for upcoming work
- **@react-three/postprocessing** for bloom, vignette and the impact jolt
- **marked** turns the Markdown in `content/` into the project, research and journal pages; **Keystatic** is the editor at `/keystatic`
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

## Posting (projects, research notes, journal entries)

Posts are Markdown files in `content/projects/`, `content/research/` and `content/journal/`. Write them in the editor:

1. `npm run dev`, then open http://localhost:3000/keystatic.
2. Pick a section, fill in the fields and write. Images you drop in are saved to `public/posts/`.
3. Untick **Draft** when it's ready (drafts never appear in production builds), save, then commit and push.

A YouTube or Instagram link on its own line becomes a click-to-load embed, and the **Featured video** field puts one at the top. Every post ends with a "Challenge this" strip that links to where people can respond (the post's YouTube/Instagram/GitHub, or BBU's channels). There are no on-site comments yet. The RSS feed is at `/feed.xml`: set `NEXT_PUBLIC_SITE_URL` to the live address so its links are absolute. Writing by hand still works: copy a file from `content/_templates/`. See `content/README.md`.

The editor is configured in `keystatic.config.ts`. In local mode it only exists under `npm run dev`. Production builds return 404 for `/keystatic` and `/api/keystatic`, so the live site never writes files.

**Posting from anywhere (later, once the repo is on GitHub and the site runs on Cloudflare Workers):** set `NEXT_PUBLIC_KEYSTATIC_REPO=Onkarbytes/<repo>` and open `/keystatic` on the dev server once. Keystatic walks you through creating a GitHub App and writes `KEYSTATIC_GITHUB_CLIENT_ID`, `KEYSTATIC_GITHUB_CLIENT_SECRET`, `KEYSTATIC_SECRET` and `NEXT_PUBLIC_KEYSTATIC_GITHUB_APP_SLUG` to `.env`. Add the same values as Worker secrets/vars, and saving on the live `/keystatic` commits to GitHub, which triggers a rebuild. This needs the Workers deployment, because a fully static export has no server for `/api/keystatic`.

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
    content.ts              reads content/ (front matter + Markdown)
content/                    projects, research and journal entries as Markdown
docs/
  landing-prototype.html    the single-file prototype this was ported from
```

## Ground rules

- No invented projects, metrics, research or achievements. Upcoming work is labelled as upcoming.
- 3D has to represent a real system, not decoration.
- The previous Copilot build in `D:\githubcopilot` is reference only.
