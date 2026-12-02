import { buildLog } from "@/lib/buildinfo";
import { fmtDate, getAllListEntries, getLedger } from "@/lib/content";
import { ago, missionsFrom, PHASES, phaseIndex } from "@/lib/missions";

/**
 * Public index of what's published, for the console: posts (titles, dates, summaries, tags, how many lines of video
 * log; no bodies), the failure ledger and the mission board. Drafts never appear: publishedPosts() filters them in SQL.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const entries = await getAllListEntries();
    const items = entries.map((e) => ({
      kind: e.kind, slug: e.slug, title: e.title, date: e.date, when: fmtDate(e.date),
      summary: e.summary, tags: e.tags, discipline: e.discipline, video: e.video?.platform ?? "", log: e.marks.length,
    }));
    const failures = (await getLedger(entries)).map((f) => ({
      id: f.id, what: f.what, status: f.status, area: f.area, t: f.t, post: { title: f.post.title, href: f.post.href },
    }));
    const missions = missionsFrom(entries, Date.now(), buildLog()[0]?.d ?? "").map((m) => ({
      name: m.name, href: m.href, external: !!m.external, phase: PHASES[phaseIndex(m.phase)].label, status: m.status,
      signal: m.signal.label, bars: m.signal.bars, ago: ago(m.days), open: m.open,
    }));
    return Response.json({ items, failures, missions }, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch {
    return Response.json({ items: [], failures: [], missions: [], error: "The log is unreachable right now." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
