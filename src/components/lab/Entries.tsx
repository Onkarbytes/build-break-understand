import Link from "next/link";
import { CHALLENGE } from "@/lib/challenge";
import { fmtDate, getLedger, type Entry, type Kind, type LedgerItem } from "@/lib/content";
import { SOCIALS } from "@/lib/socials";
import ChallengeButton from "./ChallengeButton";
import Embeds from "./Embeds";
import Recorder from "./Recorder";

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
export async function EntryArticle({ e, back }: { e: Entry; back: { href: string; label: string } }) {
  const href = `/${e.kind}/${e.slug}`;
  let failures = e.failures.length ? (await getLedger()).filter((f) => f.post.href === href).reverse() : [];
  // a draft in Studio's preview isn't in the ledger yet: show its failures without ledger numbers
  const draft = e.failures.length > 0 && !failures.length;
  if (draft) failures = e.failures.map((f, i) => ({ ...f, id: `New ${i + 1}`, t: -1, post: { title: e.title, href, date: e.date, when: fmtDate(e.date), kind: e.kind } }));
  const tape = e.video?.platform === "youtube" && e.marks.length > 0 ? e.video : null;
  return (
    <article className="entry" data-challenge={e.title}>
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
        <div className="entry-meta">
          {e.discipline && <dl><dt>Discipline</dt><dd>{e.discipline}</dd></dl>}
          {e.status && <dl><dt>Status</dt><dd>{STATUS_LABEL[e.status] ?? e.status}</dd></dl>}
          {e.tags.length > 0 && <dl><dt>Tags</dt><dd className="chips">{e.tags.map((t) => <span key={t}>{t}</span>)}</dd></dl>}
          {e.links.length > 0 && <dl><dt>Links</dt><dd>{e.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.label} ↗</a>)}</dd></dl>}
        </div>
        <div>
          {tape && (
            <Recorder
              id={tape.id} title={e.title} marks={e.marks}
              failures={failures.filter((f) => f.t >= 0).map((f) => ({ id: f.id, t: f.t, what: f.what, status: f.status }))}
            />
          )}
          <div className="prose" dangerouslySetInnerHTML={{ __html: (tape ? "" : e.lead) + e.html }} />
          {failures.length > 0 && <Broke items={failures} draft={draft} />}
          <Discuss e={e} href={href} />
        </div>
      </div>
      <Embeds />
    </article>
  );
}

/** The failures this post logged, each linking to its line in the ledger. */
function Broke({ items, draft = false }: { items: LedgerItem[]; draft?: boolean }) {
  const open = items.filter((i) => i.status !== "fixed").length;
  return (
    <section className="entry-broke" aria-labelledby="broke-h">
      <div className="entry-broke-head">
        <h2 id="broke-h">What broke here</h2>
        <span>{items.length} logged · {open ? `${open} still open` : "all fixed"}</span>
      </div>
      <ol>
        {items.map((i) => (
          <li key={i.id} className={`is-${i.status}`}>
            {(() => {
              const row = (
                <>
                  <span className="eb-id">{i.id}</span>
                  <i className={`fx-dot is-${i.status}`} aria-hidden="true" />
                  <span className="eb-what">{i.what}</span>
                  <span className="eb-st">{i.status === "fixed" ? "Fixed" : i.status === "broke" ? "Still broken" : "Unsolved"}</span>
                </>
              );
              return draft ? <span className="eb-row">{row}</span> : <Link href={`/failures#${i.id}`}>{row}</Link>;
            })()}
          </li>
        ))}
      </ol>
      {!draft && <Link href="/failures" className="entry-broke-all">The whole failure ledger</Link>}
    </section>
  );
}

/** No comments on the site: challenges go to GitHub Discussions, and conversation to where the video lives. */
function Discuss({ e, href }: { e: Entry; href: string }) {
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
      <p>Select any sentence to challenge just that part, or challenge the whole post. Challenges open as public discussions on GitHub and get answered there, in the open.</p>
      <div className="entry-discuss-acts">
        <ChallengeButton target={{ title: e.title, url: href }} label="Challenge this post" className="tool-btn is-solid" />
        <a href={`https://github.com/${CHALLENGE.repo}/discussions/categories/${CHALLENGE.category}`} target="_blank" rel="noreferrer">Open challenges ↗</a>
      </div>
      <ul>{items.map((i) => <li key={i.href}><a href={i.href} target="_blank" rel="noreferrer">{i.label} ↗</a></li>)}</ul>
    </section>
  );
}
