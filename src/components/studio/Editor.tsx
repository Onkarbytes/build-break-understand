"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { countWords, KIND_LABEL, slugify, type PostDoc, type PostFields } from "@/lib/studio/model";
import { ago, api } from "./api";
import { ImageLinkDialog } from "./Media";
import RichText from "./RichText";
import { Settings } from "./Settings";
import { useToast } from "./Toast";

type Save = "saved" | "dirty" | "saving" | "error";
type View = "write" | "split" | "preview";
const pick = (d: PostDoc): PostFields => ({
  title: d.title, date: d.date, summary: d.summary, status: d.status, discipline: d.discipline,
  tags: d.tags, cover: d.cover, video: d.video, links: d.links, failures: d.failures ?? [], updated: d.updated ?? "", draft: d.draft,
});

export default function Editor({ doc: initial }: { doc: PostDoc }) {
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  const [doc, setDoc] = useState(initial);
  const [fields, setFields] = useState<PostFields>(pick(initial));
  const [body, setBody] = useState(initial.body);
  const [slug, setSlug] = useState(initial.slug);
  const [pendingSlug, setPendingSlug] = useState<string | undefined>(undefined);
  const [save, setSave] = useState<Save>("saved");
  const [view, setView] = useState<View>("write");
  const [panel, setPanel] = useState(true);
  const [picker, setPicker] = useState<null | { title: string; onPick: (url: string, alt: string) => void; selected?: string }>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const [, tick] = useState(0);
  const slugTouched = useRef(!sp.get("new"));
  const frame = useRef<HTMLIFrameElement>(null);
  const scrollY = useRef(0);
  const latest = useRef({ fields, body, pendingSlug, doc });
  latest.current = { fields, body, pendingSlug, doc };
  const inflight = useRef<Promise<void> | null>(null);

  const doSave = useCallback(async (override?: Partial<PostFields>) => {
    if (inflight.current) await inflight.current;
    const { fields: f, body: b, pendingSlug: s, doc: d } = latest.current;
    const next = { ...f, ...override };
    setSave("saving");
    const p = (async () => {
      try {
        const saved = await api.save(d.kind, d.id, next, b, s);
        setDoc(saved);
        if (override) setFields((cur) => ({ ...cur, ...override }));
        if (s !== undefined) { setPendingSlug(undefined); setSlug(saved.slug); }
        if (saved.id !== d.id) window.history.replaceState(null, "", `/admin/posts/${saved.kind}/${saved.id}`);
        setSave((cur) => (cur === "saving" ? "saved" : cur));
        try { scrollY.current = frame.current?.contentWindow?.scrollY ?? 0; } catch { /* cross-origin */ }
        setPreviewKey((k) => k + 1);
      } catch (e) {
        setSave("error");
        toast((e as Error).message, "error");
      }
    })();
    inflight.current = p;
    await p;
    inflight.current = null;
  }, [toast]);

  // Autosave a moment after the last change.
  useEffect(() => {
    if (save !== "dirty") return;
    const t = setTimeout(() => doSave(), 900);
    return () => clearTimeout(t);
  }, [save, fields, body, pendingSlug, doSave]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (latest.current && save !== "saved") e.preventDefault(); };
    const keys = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); doSave(); } };
    const clock = setInterval(() => tick((n) => n + 1), 20000);
    window.addEventListener("beforeunload", warn); window.addEventListener("keydown", keys);
    return () => { window.removeEventListener("beforeunload", warn); window.removeEventListener("keydown", keys); clearInterval(clock); };
  }, [save, doSave]);

  const set = useCallback(<K extends keyof PostFields>(k: K, v: PostFields[K]) => {
    setFields((f) => ({ ...f, [k]: v })); setSave("dirty");
  }, []);
  const onBody = useCallback((md: string) => { setBody(md); setSave("dirty"); }, []);

  const onTitleBlur = () => {
    if (!slugTouched.current && fields.title.trim() && fields.title !== "Untitled") {
      const s = slugify(fields.title);
      if (s !== doc.slug) { setSlug(s); setPendingSlug(s); setSave("dirty"); }
    }
  };
  const commitSlug = () => {
    slugTouched.current = true;
    const s = slugify(slug);
    setSlug(s);
    if (s !== doc.slug) { setPendingSlug(s); setSave("dirty"); }
  };

  const publish = async (draft: boolean) => {
    await doSave({ draft });
    toast(draft ? "Moved back to drafts. It's hidden from production builds." : "Published. Commit and push to put it on the live site.");
  };

  const remove = async () => {
    try { await api.remove(doc.kind, doc.id); setSave("saved"); toast(`Deleted "${fields.title}".`); router.push("/admin/posts"); }
    catch (e) { toast((e as Error).message, "error"); }
  };

  const openPicker = (title: string, onPick: (url: string, alt: string) => void, selected?: string) => setPicker({ title, onPick, selected });

  const words = countWords(body);
  const href = `${KIND_LABEL[doc.kind].path}/${doc.slug}`;
  const saveLabel = save === "saving" ? "Saving…" : save === "dirty" ? "Unsaved changes" : save === "error" ? "Couldn't save. Retrying on your next change." : `Saved ${ago(doc.edited)}`;

  return (
    <div className={`st-editor is-${view}${panel && view === "write" ? " has-panel" : ""}`}>
      <header className="st-ebar">
        <div className="st-ebar-l">
          <Link href="/admin/posts" className="st-icon" aria-label="Back to posts"><svg viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" /></svg></Link>
          <span className="st-crumb">{KIND_LABEL[doc.kind].many}</span>
          <span className={`st-pill ${fields.draft ? "is-draft" : "is-live"}`}><i aria-hidden="true" />{fields.draft ? "Draft" : "Published"}</span>
          <span className={`st-save is-${save}`} aria-live="polite">{saveLabel}</span>
        </div>
        <div className="st-ebar-r">
          <div className="st-seg" role="group" aria-label="Layout">
            {(["write", "split", "preview"] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{v === "write" ? "Write" : v === "split" ? "Side by side" : "Preview"}</button>)}
          </div>
          {view === "write" && <button type="button" className="st-icon" aria-pressed={panel} aria-label={panel ? "Hide post settings" : "Show post settings"} title="Post settings" onClick={() => setPanel((p) => !p)}>
            <svg viewBox="0 0 16 16"><path d="M2 3h12v10H2zM10 3v10" /></svg></button>}
          {fields.draft
            ? <button type="button" className="st-btn is-primary" disabled={save === "saving"} onClick={() => publish(false)}>Publish</button>
            : <>
                <a className="st-btn" href={href} target="_blank" rel="noreferrer">View post</a>
                <button type="button" className="st-btn" disabled={save === "saving"} onClick={() => publish(true)}>Unpublish</button>
              </>}
        </div>
      </header>

      <div className="st-ebody">
        {view !== "preview" && (
          <div className="st-write">
            <div className="st-write-col">
              <textarea className="st-title" rows={1} placeholder="Title" aria-label="Title" value={fields.title === "Untitled" && !!sp.get("new") ? "" : fields.title}
                onChange={(e) => set("title", e.target.value.replace(/\n/g, ""))} onBlur={onTitleBlur}
                ref={(el) => { if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } }} autoFocus={!!sp.get("new")} />
              <textarea className="st-dek" rows={1} placeholder="One-line summary, shown in lists and link previews" aria-label="Summary" value={fields.summary}
                onChange={(e) => set("summary", e.target.value.replace(/\n/g, " "))}
                ref={(el) => { if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } }} />
              <RichText value={initial.body} onChange={onBody} onPickImage={(insert) => openPicker("Insert an image", (url, alt) => insert(url, alt))} />
              <footer className="st-wfoot">
                <span>{words} {words === 1 ? "word" : "words"}</span>
                <span>{Math.max(1, Math.round(words / 220))} min read</span>
                <span>Ctrl+S saves now. Type / to insert.</span>
              </footer>
            </div>
          </div>
        )}
        {view !== "write" && (
          <div className="st-preview">
            <div className="st-preview-bar"><span>Preview of {href}</span><span>{fields.draft ? "Draft: only you can see this preview." : "Published: this is what readers see."}</span></div>
            <iframe ref={frame} key={previewKey} src={`/admin/preview/${doc.kind}/${doc.id}`} title="Post preview"
              onLoad={() => { try { frame.current?.contentWindow?.scrollTo(0, scrollY.current); } catch { /* ignore */ } }} />
          </div>
        )}
        {view === "write" && panel && (
          <aside className="st-panel" aria-label="Post settings">
            <Settings kind={doc.kind} fields={fields} set={set} slug={slug} setSlug={(s) => { slugTouched.current = true; setSlug(s); }} commitSlug={commitSlug}
              onPickCover={() => openPicker("Choose a cover image", (url) => set("cover", url), fields.cover)} onDelete={remove} />
          </aside>
        )}
      </div>

      <ImageLinkDialog open={!!picker} title={picker?.title ?? ""} selected={picker?.selected}
        onClose={() => setPicker(null)} onPick={(url, alt) => { picker?.onPick(url, alt); setPicker(null); }} />
    </div>
  );
}
