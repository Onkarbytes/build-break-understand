import type { NextConfig } from "next";
import { execFileSync } from "node:child_process";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const dev = process.env.NODE_ENV === "development";

/**
 * Content Security Policy. What each allowance is for:
 * - script-src 'unsafe-inline': Next.js App Router streams its page data in inline <script> tags. A nonce-based
 *   policy would remove this, but it forces every page (including the static landing) to render per request.
 *   Post HTML is sanitised before it renders (src/lib/sanitize.ts), so injected inline scripts can't get in.
 *   'unsafe-eval' is dev only (React Refresh needs it). WebGL shader compilation is not eval and needs nothing.
 * - 'wasm-unsafe-eval': lets three.js helpers that ship WebAssembly decoders (Draco, Basis) run if ever used.
 * - worker-src blob:: three.js/drei loaders can start Web Workers from blob URLs.
 * - img-src data: blob: https:: procedural canvas textures, YouTube thumbnails, cover images by https link.
 * - frame-src: this site (Studio's live preview) and the two video players, which load only after a reader clicks.
 * - frame-ancestors 'self': nobody can frame the site; Studio's own preview iframe (same origin) still works.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "frame-src 'self' https://www.youtube-nocookie.com https://www.instagram.com",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "manifest-src 'self'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const security = [
  { key: "Content-Security-Policy", value: csp },
  // Legacy twin of frame-ancestors for old browsers. SAMEORIGIN (not DENY) so Studio's preview iframe works.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Sends only the origin to other sites. YouTube's player needs at least that to load embeds (it refuses no-referrer).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=()" },
  // Isolates the window from cross-origin popups. No COEP: require-corp would block the YouTube/Instagram iframes.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
];

/**
 * The last commits of the build being deployed, for the console's `git log` (lib/buildinfo.ts). Read once at build
 * time from the local checkout, so nothing is fetched at runtime. A shallow clone just gives fewer lines; no git gives none.
 */
function buildLog() {
  try {
    const out = execFileSync("git", ["log", "-n", "12", "--no-merges", "--date=short", "--format=%h%x1f%ad%x1f%s"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 });
    return out.trim().split("\n").filter(Boolean).map((l) => { const [h, d, s] = l.split("\x1f"); return { h, d, s: s.slice(0, 120) }; });
  } catch {
    const sha = process.env.WORKERS_CI_COMMIT_SHA;
    return sha ? [{ h: sha.slice(0, 7), d: new Date().toISOString().slice(0, 10), s: "(commit message unavailable in this build)" }] : [];
  }
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_BUILD_LOG: JSON.stringify(buildLog()) },
  // Let phones on the LAN load dev scripts/HMR (Next 16 blocks non-localhost origins in dev).
  allowedDevOrigins: ["192.168.1.6"],
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: security },
      // Studio and its API: never cached, never indexed.
      { source: "/admin/:path*", headers: [{ key: "Cache-Control", value: "no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/admin", headers: [{ key: "Cache-Control", value: "no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/api/admin/:path*", headers: [{ key: "Cache-Control", value: "no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default nextConfig;

// `next dev` gets the same bindings as production (D1 as a local SQLite file in .wrangler/state).
if (dev) initOpenNextCloudflareForDev();
