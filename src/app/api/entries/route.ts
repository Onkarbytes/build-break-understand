import { publishedPosts } from "@/lib/db/posts";
import { fmtDate } from "@/lib/content";

/**
 * Public index of published posts (titles, dates, summaries, tags; no bodies), for the console's `latest` and
 * `search`. Drafts never appear: publishedPosts() filters them in SQL.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const posts = await publishedPosts();
    const items = posts.map((p) => ({
      kind: p.kind, slug: p.slug, title: p.title, date: p.date, when: fmtDate(p.date),
      summary: p.summary, tags: p.tags, discipline: p.discipline,
    }));
    return Response.json({ items }, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch {
    return Response.json({ items: [], error: "The log is unreachable right now." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
