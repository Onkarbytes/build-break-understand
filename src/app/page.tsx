import Landing, { type Teaser } from "@/components/landing/Landing";
import { fmtDate, getEntries, type Kind } from "@/lib/content";

/** The landing is a client scene; the real content it points at (latest entries, how much each door holds) is read here at build time. */
export default function Home() {
  const kinds: Kind[] = ["projects", "research", "journal"];
  const all = kinds.flatMap((k) => getEntries(k));
  const latest: Teaser[] = all
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 3)
    .map((e) => ({ href: `/${e.kind}/${e.slug}`, kind: e.kind, title: e.title, summary: e.summary, date: fmtDate(e.date), minutes: e.readingMinutes }));
  const counts = Object.fromEntries(kinds.map((k) => [k, all.filter((e) => e.kind === k).length]));
  return <Landing latest={latest} counts={counts} />;
}
