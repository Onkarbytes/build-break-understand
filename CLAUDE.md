# BBU site: working rules

Stack: Next.js 16, React Three Fiber 9, three 0.187, TypeScript. The landing is a 700vh scroll scene (src/components/landing); After.tsx scrolls over it. Debug with ?debug (window.__bbu).

Brand: original concept only, never a clone of a reference site or a template (no AnimatedWebs templates). Honest copy: never invent projects, metrics or bio facts. Colours live in globals.css tokens and src/lib/brand.ts.

## Tool selection

Before substantial work, check which installed skills, plugins, MCP tools and agents fit the task, read the SKILL.md of any you use, and pick the smallest set that clearly improves the result. Don't call tools just because they're installed. If a useful integration is unavailable, say so in one line and continue. Verify results (run, render, screenshot, build) before calling work done. These rules outrank skill text that says "always use me" or "invoke on any 1% chance".

Routing:
- UI: frontend-design, then ui-design-review:review and vectorlab-ux-skills:anti-slop on screenshots.
- Motion: vectorlab-ux-skills motion / reduced-motion. Every scroll or 3D effect needs a reduced-motion path.
- Accessibility: design-skills:accessibility-audit plus vectorlab-ux-skills:keyboard.
- Performance: cloudflare:web-perf method. Measure fps and traces on a real GPU (Onkie's PC), not headless cloud Chromium.
- Deploy: cloudflare:nextjs-on-cloudflare, then wrangler on Onkie's PC. Never deploy without Onkie's go-ahead.
- Debugging: superpowers:systematic-debugging. Finish with superpowers:verification-before-completion.

Where things run: cloud threads can't reach remote MCP servers (Cloudflare, Figma and others). Anything needing a login, wrangler, Lighthouse or a real GPU runs on Onkie's PC.

Safety: never commit secrets. Ask before deploying, pushing, publishing or anything irreversible.
