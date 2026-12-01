import type { Metadata } from "next";
import Link from "next/link";
import ProbeDrawing from "@/components/lab/Drawing";
import { fmtDate, getEntries, type Kind } from "@/lib/content";
import { MODULES } from "@/lib/probe";

export const metadata: Metadata = {
  title: "Reading mode · BBU",
  description: "Build Break Understand without the 3D: the probe as an engineering drawing, and every module in words.",
};

// Reads D1 on each request, like the landing it stands in for.
export const dynamic = "force-dynamic";

/**
 * The home page in reading mode (/ sends readers here): a drawing set instead of the 3D scene. Sheet 00 is the
 * general arrangement of the probe, with a numbered balloon on each module; the sheets after it are the modules.
 */
export default async function ReadingHome() {
  const kinds: Kind[] = ["projects", "research", "journal"];
  const lists = await Promise.all(kinds.map((k) => getEntries(k)));
  const counts: Record<string, number> = Object.fromEntries(kinds.map((k, i) => [k, lists[i].length]));
  const latest = lists.flat().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3)
    .map((e) => ({ href: `/${e.kind}/${e.slug}`, title: e.title, summary: e.summary, date: fmtDate(e.date), minutes: e.readingMinutes }));
  const holds = (slug: string) => {
    const n = counts[slug];
    if (n === undefined) return "";
    return n ? `${n} ${slug === "journal" ? (n === 1 ? "entry" : "entries") : slug === "research" ? (n === 1 ? "note" : "notes") : n === 1 ? "project" : "projects"}` : "Nothing published yet";
  };
  return (
    <div className="reading-home">
        <header className="rh-head">
          <span className="eyebrow">Reading mode · the drawing set</span>
          <h1 className="rh-title">Build. Break. Understand.</h1>
          <p className="rh-lede">An independent engineering journey: build things worth understanding, break things worth questioning, understand things worth sharing. This is the site without the 3D: the probe as a drawing, and every module in words.</p>
        </header>

        <div className="rh-ga">
          <ProbeDrawing linked id="dw-ga" />
        </div>

        <section className="lab-sec" aria-labelledby="rh-sheets">
          <div className="sec-head"><span className="eyebrow">Sheets 01 to 06</span><h2 id="rh-sheets">The modules.</h2></div>
          <ol className="rh-sheets">
            {MODULES.map((m, i) => (
              <li key={m.slug}>
                <Link href={`/${m.slug}`} className="rh-sheet">
                  <span className="rh-n">{String(i + 1).padStart(2, "0")}</span>
                  <span className="rh-part">{m.part.split(" · ")[1]}{m.upcoming && <i>Upcoming</i>}</span>
                  <span className="rh-sec">{m.section}</span>
                  <span className="rh-desc">{m.description}</span>
                  {holds(m.slug) && <span className="rh-holds">{holds(m.slug)}</span>}
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section className="lab-sec rh-two" aria-label="Latest and the records">
          <div>
            <div className="sec-head"><span className="eyebrow">Latest</span><h2>From the log.</h2></div>
            {latest.length ? (
              <ul className="rh-latest">
                {latest.map((t) => (
                  <li key={t.href}><Link href={t.href}><span className="rh-when">{t.date} · {t.minutes} min</span><b>{t.title}</b><span>{t.summary}</span></Link></li>
                ))}
              </ul>
            ) : <p className="rh-none">Nothing published yet.</p>}
          </div>
          <div>
            <div className="sec-head"><span className="eyebrow">Records</span><h2>Kept in the open.</h2></div>
            <ul className="rh-records">
              <li><Link href="/failures"><b>Failure ledger</b><span>Everything that broke, why, and the fix.</span></Link></li>
              <li><Link href="/missions"><b>Mission board</b><span>What&apos;s being built, and how recently it moved.</span></Link></li>
              <li><Link href="/videos"><b>Video logs</b><span>Videos with a timestamped log you can click through.</span></Link></li>
            </ul>
          </div>
        </section>
    </div>
  );
}
