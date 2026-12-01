import { getAllEntries, type Entry } from "@/lib/content";

/** RSS 2.0 feed of every published entry, read from D1. Set NEXT_PUBLIC_SITE_URL to the live address. */
export const dynamic = "force-dynamic";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const LABEL = { journal: "Journal", projects: "Projects", research: "Research" } as const;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
// Embeds are click-to-load buttons on the site; in a feed reader, leave a plain link instead.
const feedHtml = (e: Entry) =>
  (e.lead + e.html).replace(/<figure class="embed[\s\S]*?<figcaption>([\s\S]*?)<\/figcaption><\/figure>/g, "<p>$1</p>");

export async function GET() {
  const all = (await getAllEntries()).slice(0, 50);
  const items = all.map((e) => {
    const url = `${SITE}/${e.kind}/${e.slug}`;
    return `    <item>
      <title>${esc(e.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${new Date(`${e.date}T12:00:00Z`).toUTCString()}</pubDate>
      <category>${LABEL[e.kind]}</category>
${e.tags.map((t) => `      <category>${esc(t)}</category>`).join("\n")}
      <description>${esc(e.summary)}</description>
      <content:encoded><![CDATA[${feedHtml(e).replace(/]]>/g, "]]]]><![CDATA[>")}]]></content:encoded>
    </item>`;
  }).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Build. Break. Understand.</title>
    <link>${SITE}</link>
    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml" />
    <description>An independent engineering journey: projects, research notes and the build log.</description>
    <language>en</language>
${all[0] ? `    <lastBuildDate>${new Date(`${all[0].date}T12:00:00Z`).toUTCString()}</lastBuildDate>\n` : ""}${items}
  </channel>
</rss>
`;
  // Feed readers poll often; let Cloudflare's edge cache absorb most of it (5 min fresh, 1 h stale).
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" } });
}
