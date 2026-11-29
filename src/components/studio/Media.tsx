"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaItem } from "@/lib/studio/model";
import { api, fmtBytes } from "./api";
import { useToast } from "./Toast";

/** Upload helper with drag-and-drop. Calls onDone for each uploaded image. */
export function useUpload(onDone: (m: MediaItem) => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(0);
  const upload = useCallback(async (files: FileList | File[]) => {
    for (const f of Array.from(files)) {
      setBusy((n) => n + 1);
      try { onDone(await api.upload(f)); }
      catch (e) { toast(`${f.name}: ${(e as Error).message}`, "error"); }
      finally { setBusy((n) => n - 1); }
    }
  }, [onDone, toast]);
  return { upload, busy: busy > 0 };
}

function Grid({ items, onPick, selected, onDelete }: {
  items: MediaItem[]; onPick?: (m: MediaItem) => void; selected?: string; onDelete?: (m: MediaItem) => void;
}) {
  const toast = useToast();
  return (
    <ul className="st-media-grid">
      {items.map((m) => (
        <li key={m.name} className={selected === m.url ? "is-selected" : undefined}>
          {onPick ? (
            <button type="button" className="st-media-thumb" onClick={() => onPick(m)} aria-label={`Use ${m.name}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt="" loading="lazy" />
            </button>
          ) : (
            <a className="st-media-thumb" href={m.url} target="_blank" rel="noreferrer" aria-label={`Open ${m.name}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt="" loading="lazy" />
            </a>
          )}
          <div className="st-media-info">
            <b title={m.name}>{m.name}</b>
            <span>{fmtBytes(m.bytes)}{" "}{m.usedIn.length ? <>in {m.usedIn.length === 1 ? <Link href={`/studio/posts/${m.usedIn[0].kind}/${m.usedIn[0].id}`}>{m.usedIn[0].title}</Link> : `${m.usedIn.length} posts`}</> : "unused"}</span>
          </div>
          {!onPick && (
            <div className="st-media-act">
              <button type="button" className="st-btn is-small" onClick={() => navigator.clipboard.writeText(m.url).then(() => toast("Copied the image path."))}>Copy path</button>
              {onDelete && <button type="button" className="st-btn is-small is-danger-ghost" disabled={m.usedIn.length > 0}
                title={m.usedIn.length ? "Used in a post. Remove it there first." : undefined} onClick={() => onDelete(m)}>Delete</button>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function DropZone({ onFiles, busy, compact }: { onFiles: (f: FileList) => void; busy: boolean; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div className={`st-drop${over ? " is-over" : ""}${compact ? " is-compact" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files); }}>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = ""; }} />
      <button type="button" className="st-btn" onClick={() => input.current?.click()} disabled={busy}>{busy ? "Uploading…" : "Upload images"}</button>
      <span>or drop them here. PNG, JPG, WebP, GIF, AVIF or SVG, up to 10 MB.</span>
    </div>
  );
}

export function MediaLibrary({ items: initial }: { items: MediaItem[] }) {
  const toast = useToast();
  const [items, setItems] = useState(initial);
  const { upload, busy } = useUpload(useCallback((m: MediaItem) => setItems((xs) => [m, ...xs]), []));
  const remove = async (m: MediaItem) => {
    try { await api.removeMedia(m.name); setItems((xs) => xs.filter((x) => x.name !== m.name)); toast(`Deleted ${m.name}.`); }
    catch (e) { toast((e as Error).message, "error"); }
  };
  const total = items.reduce((s, m) => s + m.bytes, 0);
  return (
    <div className="st-page">
      <header className="st-head">
        <div><h1>Media</h1><p className="st-sub">{items.length ? `${items.length} image${items.length === 1 ? "" : "s"}, ${fmtBytes(total)}. Stored in public/posts and served from /posts/.` : "Images for covers and posts. Stored in public/posts."}</p></div>
      </header>
      <DropZone onFiles={upload} busy={busy} />
      {items.length ? <Grid items={items} onDelete={remove} /> : <div className="st-empty"><h2>No images yet.</h2><p>Upload one here, or drop it straight into a post while you write.</p></div>}
    </div>
  );
}

/** Modal used by the editor to choose or upload an image. */
export function MediaPicker({ open, onClose, onPick, selected, title }: {
  open: boolean; onClose: () => void; onPick: (m: MediaItem) => void; selected?: string; title: string;
}) {
  const toast = useToast();
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { upload, busy } = useUpload(useCallback((m: MediaItem) => onPick(m), [onPick]));
  useEffect(() => {
    const d = dialog.current; if (!d) return;
    if (open && !d.open) { d.showModal(); api.media().then(setItems).catch((e) => toast((e as Error).message, "error")); }
    if (!open && d.open) d.close();
  }, [open, toast]);
  return (
    <dialog ref={dialog} className="st-dialog" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      <header><h2>{title}</h2><button type="button" className="st-icon" onClick={onClose} aria-label="Close"><svg viewBox="0 0 16 16"><path d="m4 4 8 8M12 4l-8 8" /></svg></button></header>
      <DropZone onFiles={upload} busy={busy} compact />
      {items === null ? <p className="st-sub">Loading images…</p> : items.length ? <Grid items={items} onPick={onPick} selected={selected} /> : <p className="st-sub">No images yet. Upload one above.</p>}
    </dialog>
  );
}
