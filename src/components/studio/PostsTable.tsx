"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { KIND_LABEL, KINDS, type Kind, type PostMeta } from "@/lib/studio/model";
import { ago, api, fmtDay } from "./api";
import NewPost from "./NewPost";
import { StatusPill } from "./Status";
import { useToast } from "./Toast";

type Sort = "edited" | "date" | "title";

export default function PostsTable({ posts: initial }: { posts: PostMeta[] }) {
  const sp = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const [posts, setPosts] = useState(initial);
  const [kind, setKind] = useState<Kind | "all">((sp.get("kind") as Kind) ?? "all");
  const [status, setStatus] = useState<"all" | "live" | "draft">((sp.get("status") as "draft") ?? "all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("edited");
  const [confirm, setConfirm] = useState<string | null>(null);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return posts
      .filter((p) => kind === "all" || p.kind === kind)
      .filter((p) => status === "all" || (status === "draft" ? p.draft : !p.draft))
      .filter((p) => !needle || [p.title, p.summary, p.slug, ...p.tags].join(" ").toLowerCase().includes(needle))
      .sort((a, b) => sort === "edited" ? b.edited - a.edited : sort === "date" ? (a.date < b.date ? 1 : -1) : a.title.localeCompare(b.title));
  }, [posts, kind, status, q, sort]);

  const count = (k: Kind | "all") => posts.filter((p) => k === "all" || p.kind === k).length;

  const remove = async (p: PostMeta) => {
    try {
      await api.remove(p.kind, p.id);
      setPosts((xs) => xs.filter((x) => !(x.kind === p.kind && x.id === p.id)));
      toast(`Deleted "${p.title}".`);
    } catch (e) { toast((e as Error).message, "error"); }
    setConfirm(null);
  };

  return (
    <div className="st-page">
      <header className="st-head">
        <div><h1>Posts</h1><p className="st-sub">Everything on the Journal, Projects and Research pages.</p></div>
        <NewPost />
      </header>

      <div className="st-tabs" role="tablist" aria-label="Section">
        {(["all", ...KINDS] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>
            {k === "all" ? "All" : KIND_LABEL[k].many}<span>{count(k)}</span>
          </button>
        ))}
      </div>

      <div className="st-filters">
        <label className="st-search">
          <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
          <input type="search" placeholder="Search titles, summaries and tags" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search posts" />
        </label>
        <div className="st-seg" role="group" aria-label="Status">
          {([["all", "Any status"], ["live", "Published"], ["draft", "Drafts"]] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={status === v} onClick={() => setStatus(v)}>{l}</button>
          ))}
        </div>
        <label className="st-select">
          <span>Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="edited">Last edited</option>
            <option value="date">Post date</option>
            <option value="title">Title</option>
          </select>
        </label>
      </div>

      {rows.length ? (
        <div className="st-table" role="table" aria-label="Posts">
          <div className="st-tr is-head" role="row">
            <span role="columnheader">Title</span><span role="columnheader">Section</span><span role="columnheader">Status</span>
            <span role="columnheader">Post date</span><span role="columnheader">Edited</span><span role="columnheader"><span className="sr-only">Actions</span></span>
          </div>
          {rows.map((p) => {
            const key = `${p.kind}/${p.id}`;
            return (
              <div key={key} className="st-tr" role="row" onClick={(e) => { if (!(e.target as Element).closest("button,a")) router.push(`/studio/posts/${key}`); }}>
                <span role="cell" className="st-td-title">
                  <Link href={`/studio/posts/${key}`}>{p.title || "Untitled"}</Link>
                  <small>{p.summary || `${p.words} words`}</small>
                </span>
                <span role="cell">{KIND_LABEL[p.kind].one}</span>
                <span role="cell"><StatusPill draft={p.draft} /></span>
                <span role="cell" className="st-num">{fmtDay(p.date)}</span>
                <span role="cell" className="st-num">{ago(p.edited)}</span>
                <span role="cell" className="st-td-act">
                  {confirm === key ? (
                    <>
                      <button type="button" className="st-btn is-danger is-small" onClick={() => remove(p)}>Delete</button>
                      <button type="button" className="st-btn is-small" onClick={() => setConfirm(null)}>Keep</button>
                    </>
                  ) : (
                    <>
                      {!p.draft && <a className="st-icon" href={`${KIND_LABEL[p.kind].path}/${p.slug}`} target="_blank" rel="noreferrer" aria-label={`View "${p.title}" on the site`}>
                        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9 2h5v5M14 2 7 9M12 10v4H2V4h4" /></svg></a>}
                      <button type="button" className="st-icon" aria-label={`Delete "${p.title}"`} onClick={() => setConfirm(key)}>
                        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9" /></svg>
                      </button>
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="st-empty">
          <h2>{posts.length ? "No posts match." : "No posts yet."}</h2>
          <p>{posts.length ? "Try another section, status or search." : "Start with a journal entry: what you built, broke or learned today."}</p>
          {!posts.length && <NewPost label="Write the first post" align="start" />}
        </div>
      )}
    </div>
  );
}
