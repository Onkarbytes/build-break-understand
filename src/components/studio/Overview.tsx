"use client";
import Link from "next/link";
import { KIND_LABEL, KINDS, type PostMeta } from "@/lib/studio/model";
import { ago, fmtDay } from "./api";
import NewPost, { useCreate } from "./NewPost";
import { StatusPill } from "./Status";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function Overview({ posts }: { posts: PostMeta[] }) {
  const { create, busy } = useCreate();
  const drafts = posts.filter((p) => p.draft);
  const current = drafts[0];
  const recent = posts.slice(0, 6);
  return (
    <div className="st-page">
      <header className="st-head">
        <div>
          <h1>Overview</h1>
          <p className="st-sub">{posts.length ? `${plural(posts.length - drafts.length, "post")} published, ${plural(drafts.length, "draft")} in progress.` : "Nothing written yet. Your first post starts here."}</p>
        </div>
        <NewPost />
      </header>

      {current ? (
        <section className="st-resume" aria-labelledby="resume-h">
          <div className="st-resume-meta">
            <span>{KIND_LABEL[current.kind].one}</span>
            <span>Edited {ago(current.edited)}</span>
            <span>{plural(current.words, "word")}</span>
          </div>
          <h2 id="resume-h">{current.title || "Untitled"}</h2>
          {current.summary ? <p>{current.summary}</p> : <p className="is-muted">No summary yet.</p>}
          <div className="st-resume-actions">
            <Link className="st-btn is-primary" href={`/studio/posts/${current.kind}/${current.id}`}>Continue writing</Link>
            {drafts.length > 1 && <Link className="st-btn" href="/studio/posts?status=draft">{plural(drafts.length - 1, "other draft")}</Link>}
          </div>
        </section>
      ) : (
        <section className="st-resume is-empty">
          <h2>No drafts in progress.</h2>
          <p>Log what you built or broke today. It starts as a draft, so nothing goes live until you publish it.</p>
          <div className="st-resume-actions">
            <button type="button" className="st-btn is-primary" disabled={busy} onClick={() => create("journal")}>Write a journal entry</button>
          </div>
        </section>
      )}

      <section className="st-sections" aria-label="Sections">
        {KINDS.map((k) => {
          const all = posts.filter((p) => p.kind === k);
          const live = all.filter((p) => !p.draft);
          const latest = [...live].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
          return (
            <article key={k} className="st-section">
              <header>
                <h3>{KIND_LABEL[k].many}</h3>
                <Link href={`/studio/posts?kind=${k}`} className="st-link">View all</Link>
              </header>
              <p className="st-count"><b>{live.length}</b> published{all.length - live.length ? `, ${all.length - live.length} draft${all.length - live.length === 1 ? "" : "s"}` : ""}</p>
              <p className="st-latest">{latest ? <>Latest: <Link href={`/studio/posts/${k}/${latest.id}`}>{latest.title}</Link> <span>{fmtDay(latest.date)}</span></> : "Nothing published here yet."}</p>
              <button type="button" className="st-btn is-ghost" disabled={busy} onClick={() => create(k)}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>New {KIND_LABEL[k].one.toLowerCase()}
              </button>
            </article>
          );
        })}
      </section>

      {recent.length > 0 && (
        <section aria-labelledby="recent-h">
          <h2 id="recent-h" className="st-h2">Recently edited</h2>
          <ul className="st-recent">
            {recent.map((p) => (
              <li key={`${p.kind}/${p.id}`}>
                <Link href={`/studio/posts/${p.kind}/${p.id}`}>
                  <span className="st-recent-t">{p.title || "Untitled"}</span>
                  <span className="st-recent-k">{KIND_LABEL[p.kind].one}</span>
                  <StatusPill draft={p.draft} />
                  <span className="st-recent-e">{ago(p.edited)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
