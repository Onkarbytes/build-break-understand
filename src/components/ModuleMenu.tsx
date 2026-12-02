"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useExit } from "@/lib/useExit";

export type MenuItem = { key: string; part: string; label: string; upcoming?: boolean; href?: string; current?: boolean; onSelect?: () => void };

/**
 * Section menu for narrow screens, where the pill nav hides its links. A "Menu" button in the pill opens a
 * full-screen sheet listing the six modules, styled like the footer index. Escape or the close button shuts it
 * and focus returns to the button. The sheet is portalled to <body>: the pill's transform and backdrop-filter
 * would otherwise trap a fixed-position child inside the pill.
 */
export default function ModuleMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const { shown, leaving } = useExit(open);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const btn = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.classList.add("menu-open");
    sheet.current?.querySelector<HTMLElement>("a, button.msheet-item")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); btn.current?.focus(); return; }
      if (e.key !== "Tab" || !sheet.current) return;
      const f = [...sheet.current.querySelectorAll<HTMLElement>("a, button")];
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); root.classList.remove("menu-open"); };
  }, [open]);

  const close = () => { setOpen(false); btn.current?.focus(); };

  return (
    <>
      <button ref={btn} type="button" className="menu-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(true)}>
        Menu
      </button>
      {mounted && createPortal(<div ref={sheet} id={id} className={`msheet${leaving ? " out" : ""}`} role="dialog" aria-modal="true" aria-label="Sections" hidden={!shown} inert={leaving} data-lenis-prevent>
        <div className="msheet-top">
          <span className="msheet-eyebrow">Modules</span>
          <button type="button" className="msheet-close" onClick={close}>Close</button>
        </div>
        <ol className="msheet-list">
          {items.map((m, i) => {
            const body = (
              <>
                <span className="msheet-part">{m.part}</span>
                <b>{m.label}{m.upcoming && <i>Upcoming</i>}</b>
              </>
            );
            return (
              <li key={m.key} style={{ ["--i" as string]: i }}>
                {m.href
                  ? <Link href={m.href} className="msheet-item" aria-current={m.current ? "page" : undefined} onClick={() => setOpen(false)}>{body}</Link>
                  : <button type="button" className="msheet-item" onClick={() => { btn.current?.focus(); setOpen(false); m.onSelect?.(); }}>{body}</button>}
              </li>
            );
          })}
        </ol>
      </div>, document.body)}
    </>
  );
}
