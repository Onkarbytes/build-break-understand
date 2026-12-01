import Landing, { type Teaser } from "@/components/landing/Landing";
import { fmtDate, getEntries, type Kind } from "@/lib/content";

// The latest entries come from D1, so read them on each request (like the Journal/Projects/Research pages).
export const dynamic = "force-dynamic";

/** The landing is a client scene; the real content it points at (latest entries, how much each door holds) is read here on the server. */
export default async function Home() {
  const kinds: Kind[] = ["projects", "research", "journal"];
  const lists = await Promise.all(kinds.map((k) => getEntries(k)));
  const all = lists.flat();
  const latest: Teaser[] = [...all]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 3)
    .map((e) => ({ href: `/${e.kind}/${e.slug}`, kind: e.kind, title: e.title, summary: e.summary, date: fmtDate(e.date), minutes: e.readingMinutes }));
  const counts = Object.fromEntries(kinds.map((k, i) => [k, lists[i].length]));
  return <Landing latest={latest} counts={counts} />;
}
