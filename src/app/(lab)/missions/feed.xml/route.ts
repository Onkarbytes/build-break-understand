import { buildLog } from "@/lib/buildinfo";
import { getAllListEntries } from "@/lib/content";
import { PHASES, missionsFrom } from "@/lib/missions";

/**
 * RSS for the mission board: one item per mission, re-issued (new guid) whenever its last-updated date changes,
 * so a reader shows a mission again each time it moves.
 */
export const dynamic = "force-dynamic";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

export async function GET() {
  const missions = missionsFrom(await getAllListEntries(), Date.now(), buildLog()[0]?.d ?? "");
  const items = missions.map((m) => {
    const url = m.external ? m.href : `${SITE}${m.href}`;
    const phase = PHASES.find((p) => p.key === m.phase)!;
    const lines = [
      `${phase.label}${m.status && m.status !== phase.label ? ` (${m.status})` : ""}. ${phase.note}`,
      m.summary,
      m.open ? `${m.open} open ${m.open === 1 ? "failure" : "failures"}.` : "",
    ].filter(Boolean);
    return `    <item>
      <title>${esc(`${m.name}: ${phase.label}`)}</title>
      <link>${esc(url)}</link>
      <guid isPermaLink="false">${esc(`${m.key}@${m.updated || "pad"}`)}</guid>
${m.updated ? `      <pubDate>${new Date(`${m.updated}T12:00:00Z`).toUTCString()}</pubDate>\n` : ""}      <category>${m.kind === "projects" ? "Project" : "Research"}</category>
      <description>${esc(lines.join(" "))}</description>
    </item>`;
  }).join("\n");
  const newest = missions.find((m) => m.updated)?.updated;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>BBU mission board</title>
    <link>${SITE}/missions</link>
    <atom:link href="${SITE}/missions/feed.xml" rel="self" type="application/rss+xml" />
    <description>Projects and research threads on the build-break-understand cycle, re-issued each time one moves.</description>
    <language>en</language>
${newest ? `    <lastBuildDate>${new Date(`${newest}T12:00:00Z`).toUTCString()}</lastBuildDate>\n` : ""}${items}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" } });
}
