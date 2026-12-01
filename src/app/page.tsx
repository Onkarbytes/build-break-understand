import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Landing, { type Teaser } from "@/components/landing/Landing";
import { fmtDate, getEntries, type Kind } from "@/lib/content";
import { MODULES } from "@/lib/probe";
import { READ_COOKIE } from "@/lib/reading";

// The latest entries come from D1, so read them on each request (like the Journal/Projects/Research pages).
export const dynamic = "force-dynamic";

/** The landing is a client scene; the real content it points at (latest entries, how much each door holds) is read here on the server. */
export default async function Home({ searchParams }: { searchParams: Promise<{ read?: string; part?: string }> }) {
  // reading mode (no WebGL) has its own home: the cookie, or ?read=1 from a link (?read=0 switches it off).
  // A blueprint link to one part (?part=journal) goes to that module's page, where the part is drawn.
  const { read, part } = await searchParams;
  if (read === "1" || (read !== "0" && (await cookies()).get(READ_COOKIE)?.value === "1")) {
    const m = MODULES.find((x) => x.slug === part);
    redirect(`${m ? `/${m.slug}` : "/read"}${read === "1" ? "?read=1" : ""}`);
  }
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
