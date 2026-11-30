"use client";
import { useState } from "react";
import { parseVideo } from "@/lib/embeds";
import { DISCIPLINES, KIND_LABEL, STATUSES, slugify, type Kind, type PostFields } from "@/lib/studio/model";

export function Settings({ kind, fields, set, slug, setSlug, commitSlug, onPickCover, onDelete }: {
  kind: Kind;
  fields: PostFields;
  set: <K extends keyof PostFields>(k: K, v: PostFields[K]) => void;
  slug: string;
  setSlug: (s: string) => void;
  commitSlug: () => void;
  onPickCover: () => void;
  onDelete: () => void;
}) {
  const [tag, setTag] = useState("");
  const [confirm, setConfirm] = useState(false);
  const statuses = STATUSES[kind];
  const v = fields.video ? parseVideo(fields.video) : null;
  const addTag = () => {
    const t = tag.trim().replace(/,$/, "");
    if (t && !fields.tags.includes(t)) set("tags", [...fields.tags, t]);
    setTag("");
  };
  return (
    <div className="st-settings">
      <section>
        <h3>Publishing</h3>
        <label className="st-field">
          <span>Post date</span>
          <input type="date" value={fields.date} onChange={(e) => set("date", e.target.value)} />
        </label>
        <label className="st-field">
          <span>Address</span>
          <div className="st-slug">
            <span>{KIND_LABEL[kind].path}/</span>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} onBlur={commitSlug} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              aria-describedby="slug-hint" spellCheck={false} />
          </div>
          <small id="slug-hint">{slugify(slug) !== slug ? `Will be saved as ${slugify(slug)}` : fields.draft ? "Changing it later breaks old links, so settle it before publishing." : "Changing this breaks links people already have."}</small>
        </label>
      </section>

      {(statuses || kind !== "journal") && (
        <section>
          <h3>{kind === "projects" ? "Project" : "Research"}</h3>
          {statuses && (
            <div className="st-field" role="group" aria-label="Status">
              <span>Status</span>
              <div className="st-seg is-wrap">
                {statuses.map((s) => <button key={s.value} type="button" aria-pressed={fields.status === s.value} onClick={() => set("status", s.value)}>{s.label}</button>)}
              </div>
            </div>
          )}
          <label className="st-field">
            <span>Discipline</span>
            <select value={fields.discipline} onChange={(e) => set("discipline", e.target.value)}>
              <option value="">Not set</option>
              {DISCIPLINES.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
        </section>
      )}

      <section>
        <h3>Tags</h3>
        <div className="st-chips">
          {fields.tags.map((t) => (
            <span key={t} className="st-chip">{t}<button type="button" aria-label={`Remove tag ${t}`} onClick={() => set("tags", fields.tags.filter((x) => x !== t))}>×</button></span>
          ))}
          <input value={tag} placeholder={fields.tags.length ? "Add another" : "Add a tag, press Enter"} aria-label="Add a tag"
            onChange={(e) => (e.target.value.endsWith(",") ? (setTag(e.target.value), setTimeout(addTag)) : setTag(e.target.value))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } if (e.key === "Backspace" && !tag && fields.tags.length) set("tags", fields.tags.slice(0, -1)); }}
            onBlur={addTag} />
        </div>
      </section>

      <section>
        <h3>Cover image</h3>
        {fields.cover ? (
          <div className="st-cover">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fields.cover} alt="" />
            <div><button type="button" className="st-btn is-small" onClick={onPickCover}>Change</button><button type="button" className="st-btn is-small" onClick={() => set("cover", "")}>Remove</button></div>
          </div>
        ) : (
          <button type="button" className="st-cover-empty" onClick={onPickCover}>Add a cover by its link. It shows above the post and in link previews.</button>
        )}
      </section>

      <section>
        <h3>Featured video</h3>
        <label className="st-field">
          <span className="sr-only">Featured video link</span>
          <input type="url" placeholder="YouTube or Instagram link" value={fields.video} onChange={(e) => set("video", e.target.value)} aria-describedby="video-hint" />
          <small id="video-hint" className={fields.video && !v ? "is-error" : undefined}>
            {!fields.video ? "Shown at the top of the post." : v ? `${v.platform === "youtube" ? "YouTube" : "Instagram"} ${v.kind ?? "video"} found. It loads when a reader clicks it.` : "That isn't a YouTube or Instagram video link."}
          </small>
        </label>
      </section>

      <section>
        <h3>Links</h3>
        {fields.links.map((l, i) => (
          <div key={i} className="st-linkrow">
            <input placeholder="Label" aria-label={`Link ${i + 1} label`} value={l.label} onChange={(e) => set("links", fields.links.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
            <input type="url" placeholder="https://" aria-label={`Link ${i + 1} address`} value={l.url} onChange={(e) => set("links", fields.links.map((x, j) => j === i ? { ...x, url: e.target.value } : x))} />
            <button type="button" className="st-icon" aria-label={`Remove link ${i + 1}`} onClick={() => set("links", fields.links.filter((_, j) => j !== i))}><svg viewBox="0 0 16 16"><path d="m4 4 8 8M12 4l-8 8" /></svg></button>
          </div>
        ))}
        <button type="button" className="st-btn is-ghost is-small" onClick={() => set("links", [...fields.links, { label: "", url: "" }])}>Add a link</button>
        <small className="st-hint">Source code, papers, the video. GitHub links also appear under &ldquo;Challenge this&rdquo;.</small>
      </section>

      <section>
        <h3>Link preview</h3>
        <div className="st-og">
          <div className="st-og-img">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {fields.cover ? <img src={fields.cover} alt="" /> : <span>No cover image</span>}
          </div>
          <div className="st-og-txt">
            <small>Build. Break. Understand.</small>
            <b>{fields.title || "Untitled"}</b>
            <p>{fields.summary || "Add a summary under the title. It's the line people see when the link is shared."}</p>
          </div>
        </div>
      </section>

      <section className="st-danger">
        {confirm ? (
          <div className="st-confirm">
            <p>Delete this post? It&apos;s removed from the database, and this can&apos;t be undone.</p>
            <button type="button" className="st-btn is-danger is-small" onClick={onDelete}>Delete post</button>
            <button type="button" className="st-btn is-small" onClick={() => setConfirm(false)}>Keep it</button>
          </div>
        ) : <button type="button" className="st-btn is-danger-ghost is-small" onClick={() => setConfirm(true)}>Delete post</button>}
      </section>
    </div>
  );
}
