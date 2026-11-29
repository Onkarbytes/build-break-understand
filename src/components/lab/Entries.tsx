import Link from "next/link";
import { fmtDate, type Entry, type Kind } from "@/lib/content";
import { SOCIALS } from "@/lib/socials";
import Embeds from "./Embeds";

const STATUS_LABEL: Record<string, string> = {
  idea: "Idea", building: "Building", shipped: "Shipped", paused: "Paused",
  question: "Open question", investigating: "Investigating", concluded: "Concluded",
};

/** Index rows: date, title, discipline/status, with a hover sweep. Used by Projects, Research and Journal. */
export function EntryList({ entries, kind }: { entries: Entry[]; kind: Kind }) {
  return (
    <ol className="index" data-rv>
      {entries.map((e, i) => (
        <li key={e.slug} style={{ ["--i" as string]: i }}>
          <Link href={`/${kind}/${e.slug}`} className="index-row">
            <span className="ix-n">{String(entries.length - i).padStart(3, "0")}</span>
            <span className="ix-d">{fmtDate(e.date)}</span>
            <span className="ix-t">{e.title}<small>{e.summary}</small></span>
            <span className="ix-m">{[e.discipline, STATUS_LABEL[e.status] ?? ""].filter(Boolean).join(" · ") || e.tags.slice(0, 2).join(" · ")}</span>
            <span className="ix-a" aria-hidden="true">↗</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** Honest empty state: says what's missing instead of filling the page with placeholders. */
export function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="empty" data-rv>
      <span className="empty-count">000</span>
      <div>
        <h2>{title}</h2>
        <div className="empty-body">{children}</div>
      </div>
    </div>
  );
}

/** A single entry: sticky meta column on the left, the write-up on the right. */
export function EntryArticle({ e, back }: { e: Entry; back: { href: string; label: string } }) {
  return (
    <article className="entry">
      <Link href={back.href} className="entry-back" data-magnetic>← {back.label}</Link>
      <header className="entry-head">
        <span className="eyebrow">{fmtDate(e.date)} · {e.readingMinutes} min read</span>
        <h1>{e.title}</h1>
        {e.summary && <p className="entry-sum">{e.summary}</p>}
      </header>
      {e.cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <figure className="entry-cover"><img src={e.cover} alt="" /></figure>
      )}
      <div className="entry-grid">
        <aside className="entry-meta">
          {e.discipline && <dl><dt>Discipline</dt><dd>{e.discipline}</dd></dl>}
          {e.status && <dl><dt>Status</dt><dd>{STATUS_LABEL[e.status] ?? e.status}</dd></dl>}
          {e.tags.length > 0 && <dl><dt>Tags</dt><dd className="chips">{e.tags.map((t) => <span key={t}>{t}</span>)}</dd></dl>}
          {e.links.length > 0 && <dl><dt>Links</dt><dd>{e.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.label} ↗</a>)}</dd></dl>}
        </aside>
        <div>
          <div className="prose" dangerouslySetInnerHTML={{ __html: e.html }} />
          <Discuss e={e} />
        </div>
      </div>
      <Embeds />
    </article>
  );
}

/** No comments on the site (yet): point readers to where the conversation already happens. */
function Discuss({ e }: { e: Entry }) {
  const seen = new Set<string>();
  const items: { label: string; href: string }[] = [];
  const add = (label: string, href: string) => { if (!seen.has(href)) { seen.add(href); items.push({ label, href }); } };
  for (const v of e.videos) add(v.platform === "youtube" ? "Comment on YouTube" : "Comment on Instagram", v.url);
  for (const l of e.links) if (/^https:\/\/(www\.)?github\.com\//.test(l.url)) add(`${l.label} on GitHub`, l.url);
  if (!items.length) for (const s of SOCIALS) add(s.label, s.href);
  return (
    <section className="entry-discuss" aria-labelledby={`discuss-${e.slug}`}>
      <span className="eyebrow">Challenge this</span>
      <h2 id={`discuss-${e.slug}`}>Know more than this post does?</h2>
      <p>Corrections, better methods and collaboration are the point of building in public.</p>
      <ul>{items.map((i) => <li key={i.href}><a href={i.href} target="_blank" rel="noreferrer">{i.label} ↗</a></li>)}</ul>
    </section>
  );
}
