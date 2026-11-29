"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { KIND_LABEL, KINDS, type Kind } from "@/lib/studio/model";
import { api } from "./api";
import { useToast } from "./Toast";

/** "New post" button with a section menu. Creates the draft file, then opens it in the editor. */
export function useCreate() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const create = async (kind: Kind) => {
    setBusy(true);
    try {
      const doc = await api.create(kind);
      router.push(`/studio/posts/${doc.kind}/${doc.id}?new=1`);
    } catch (e) { toast((e as Error).message, "error"); setBusy(false); }
  };
  return { create, busy };
}

export default function NewPost({ label = "New post", align = "end" }: { label?: string; align?: "start" | "end" }) {
  const { create, busy } = useCreate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div className="st-newpost" ref={ref}>
      <button type="button" className="st-btn is-primary" aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>{busy ? "Creating…" : label}
      </button>
      {open && (
        <div className={`st-menu is-${align}`} role="menu">
          {KINDS.map((k) => (
            <button key={k} type="button" role="menuitem" onClick={() => { setOpen(false); create(k); }}>
              <b>{KIND_LABEL[k].one}</b>
              <span>{k === "journal" ? "What you built, broke or learned today" : k === "projects" ? "A thing you're building, with its status" : "A question you're investigating"}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
