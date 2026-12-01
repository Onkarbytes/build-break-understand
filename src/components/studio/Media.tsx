"use client";
import { useEffect, useRef, useState } from "react";

/** Same rule as the API (schema.ts): a path on this site or an https:// address. */
export const isImageSrc = (u: string) => (/^\/(?!\/)[\w\-./%]*$/.test(u) && !u.includes("..")) || /^https:\/\/[^\s"'<>]+$/.test(u);

/**
 * Studio stores text only, so images are inserted by link: a file committed under public/posts/
 * (e.g. /posts/cover.jpg) or an image already hosted elsewhere over https.
 */
export function ImageLinkDialog({ open, onClose, onPick, selected, title }: {
  open: boolean; onClose: () => void; onPick: (url: string, alt: string) => void; selected?: string; title: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    const d = dialog.current; if (!d) return;
    if (open && !d.open) { setUrl(selected ?? ""); setAlt(""); setTouched(false); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open, selected]);
  const value = url.trim();
  const ok = isImageSrc(value);
  const submit = (e: React.FormEvent) => { e.preventDefault(); setTouched(true); if (ok) onPick(value, alt.trim()); };
  return (
    <dialog ref={dialog} className="st-dialog" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      <header><h2>{title}</h2><button type="button" className="st-icon" onClick={onClose} aria-label="Close"><svg viewBox="0 0 16 16"><path d="m4 4 8 8M12 4l-8 8" /></svg></button></header>
      <form onSubmit={submit} noValidate>
        <label className="st-field">
          <span>Image address</span>
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/posts/cover.jpg or https://…" autoFocus
            aria-invalid={touched && !ok} aria-describedby="img-hint" spellCheck={false} />
          <small id="img-hint" className={touched && !ok ? "is-error" : undefined}>
            {touched && !ok ? "Use a path on this site (/posts/…) or an https:// address." : "Put files in public/posts/ in the repo, or link an image hosted over https."}
          </small>
        </label>
        <label className="st-field">
          <span>Description for screen readers</span>
          <input value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="What the image shows" />
        </label>
        {ok && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="st-imgpreview" src={value} alt="" referrerPolicy="no-referrer" />
        )}
        <div className="st-dialog-actions">
          <button type="button" className="st-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="st-btn is-primary">Use this image</button>
        </div>
      </form>
    </dialog>
  );
}
