"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import Delta from "@/components/Delta";
import { openChallenge } from "@/lib/challenge";
import type { LedgerItem } from "@/lib/content";
import { fmtTime } from "@/lib/timestamps";

/*
 * The failure ledger. One fracture runs across the top of the page, with a node for every failure in the order
 * they happened: fixed ones are stapled shut, open ones still branch. Below it, the record, filterable by status
 * and area (both kept in the address, so a filtered view can be shared).
 */

type Status = LedgerItem["status"];
const STATUS: { key: Status; label: string; empty: string }[] = [
  { key: "fixed", label: "Fixed", empty: "Nothing fixed in this area yet." },
  { key: "broke", label: "Still broken", empty: "Nothing is broken right now. That won't last." },
  { key: "unsolved", label: "Unsolved", empty: "Nothing unsolved right now. When something breaks and nobody knows why, it lands here first." },
];
const LABEL: Record<Status, string> = { fixed: "Fixed", broke: "Still broken", unsolved: "Unsolved" };

/** Small seeded generator, so the fracture is the same on every visit (and on the server). */
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const W = 1000, H = 150, MID = 76;

/**
 * The fracture: one jagged crack across a sheet of graph paper, with a node for every failure along it. Open
 * failures still branch; every stretch of the crack gets hairlines so it reads as a break, not a chart line. The
 * paper above the crack is clipped separately (top/bottom) so it can slip along the fault.
 */
function useFracture(items: LedgerItem[]) {
  return useMemo(() => {
    const R = rng(items.length * 7919 + 101);
    const pts: [number, number][] = [[0, MID]];
    let x = 0, y = MID;
    while (x < W) { x = Math.min(W, x + 14 + R() * 26); y = Math.max(30, Math.min(H - 30, y + (R() - 0.5) * 46)); pts.push([x, y]); }
    const yAt = (px: number) => {
      for (let i = 1; i < pts.length; i++) if (pts[i][0] >= px) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((px - x0) / Math.max(1e-6, x1 - x0)) * (y1 - y0); }
      return MID;
    };
    const line = (seg: [number, number][]) => seg.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
    const walk = (bx: number, by: number, steps: number, len: [number, number]) => {
      let a = (R() < 0.5 ? -1 : 1) * (0.6 + R() * 1.6);
      const seg: [number, number][] = [[bx, by]];
      for (let k = 0; k < steps; k++) { a += (R() - 0.5) * 0.9; const l = len[0] + R() * (len[1] - len[0]); bx += Math.cos(a) * l; by += Math.sin(a) * l; seg.push([bx, by]); }
      return line(seg);
    };
    // hairlines: short, faint side cracks all along the main one
    const hairs: string[] = [];
    for (let i = 1; i < pts.length - 1; i++) if (R() < 0.42) hairs.push(walk(pts[i][0], pts[i][1], 2 + Math.floor(R() * 2), [3, 8]));
    const chrono = [...items].reverse(); // oldest on the left
    const n = Math.max(1, chrono.length);
    const nodes = chrono.map((it, i) => {
      const nx = 50 + ((i + 0.5) / n) * (W - 100), ny = yAt(nx);
      const branches = it.status === "fixed" ? [] : Array.from({ length: 3 + Math.floor(R() * 2) }, () => walk(nx, ny, 3 + Math.floor(R() * 4), [7, 18]));
      return { it, x: nx, y: ny, branches };
    });
    // the two halves of the sheet, as clip-path polygons in percent (so they stretch with the strip)
    const edge = [...pts].reverse().map(([px, py]) => `${(px / W * 100).toFixed(2)}% ${(py / H * 100).toFixed(2)}%`).join(", ");
    return { path: line(pts), hairs, nodes, top: `polygon(0% 0%, 100% 0%, ${edge})`, bottom: `polygon(0% 100%, 100% 100%, ${edge})` };
  }, [items]);
}

export default function Ledger({ items, initial }: { items: LedgerItem[]; initial: { status: string; area: string } }) {
  const [status, setStatus] = useState<Status | "">(STATUS.some((s) => s.key === initial.status) ? (initial.status as Status) : "");
  const [area, setArea] = useState(initial.area);
  const [ping, setPing] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const frRef = useRef<HTMLElement>(null);
  const [cracked, setCracked] = useState(false);
  const { path, hairs, nodes, top, bottom } = useFracture(items);

  // the crack runs across once, the first time the strip is on screen
  useEffect(() => {
    const el = frRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setCracked(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const areas = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) if (i.area) m.set(i.area, (m.get(i.area) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [items]);
  const count = (s: Status) => items.filter((i) => i.status === s && (!area || i.area === area)).length;
  const shown = items.filter((i) => (!status || i.status === status) && (!area || i.area === area));
  const match = (i: LedgerItem) => (!status || i.status === status) && (!area || i.area === area);

  // keep the filters in the address (replace, not push: filtering isn't navigation)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (status) p.set("status", status); else p.delete("status");
    if (area) p.set("area", area); else p.delete("area");
    const q = p.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${q ? `?${q}` : ""}${window.location.hash}`);
  }, [status, area]);

  // arriving at /failures#F-006: light that row up once it's on screen
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (/^F-\d{3,}$/.test(id) && items.some((i) => i.id === id)) { setPing(id); const t = setTimeout(() => setPing(null), 2400); return () => clearTimeout(t); }
  }, [items]);

  const goTo = (id: string) => {
    const it = items.find((i) => i.id === id);
    if (it && !match(it)) { setStatus(""); setArea(""); }
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (!el) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      el.querySelector<HTMLElement>(".fx-what")?.focus({ preventScroll: true });
      setPing(id);
      setTimeout(() => setPing((p) => (p === id ? null : p)), 2400);
    });
  };

  const total = items.length, fixed = items.filter((i) => i.status === "fixed").length;
  const [rove, setRove] = useState(0);

  return (
    <>
      <section ref={frRef} className={`fracture${cracked ? " is-cracked" : ""}`} aria-label="Every failure on one line, oldest on the left">
        <div className="fr-sheet" aria-hidden="true">
          <i className="fr-plate is-bottom" style={{ clipPath: bottom }} />
          <i className="fr-plate is-top" style={{ clipPath: top }} />
          {nodes.filter((n) => n.it.status !== "fixed").map((n) => (
            <i key={n.it.id} className={`fr-leak is-${n.it.status}${match(n.it) ? "" : " is-dim"}`} style={{ left: `${(n.x / W) * 100}%`, top: `${(n.y / H) * 100}%` }} />
          ))}
        </div>
        <svg className="fr-crack" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <polyline className="fr-glow" points={path} />
          <polyline className="fr-gap" points={path} />
          {hairs.map((h, k) => <polyline key={k} className="fr-hair" points={h} />)}
          <polyline className="fr-line" points={path} />
          {nodes.map((n) => n.branches.map((b, k) => <polyline key={`${n.it.id}-${k}`} className={`fr-branch is-${n.it.status}${match(n.it) ? "" : " is-dim"}`} points={b} />))}
        </svg>
        {nodes.map((n, k) => (
          <button
            key={n.it.id} type="button" className={`fr-node is-${n.it.status}${match(n.it) ? "" : " is-dim"}${ping === n.it.id ? " is-ping" : ""}`}
            style={{ left: `${(n.x / W) * 100}%`, top: `${(n.y / H) * 100}%`, ["--at" as string]: (n.x / W).toFixed(3) }}
            onClick={() => goTo(n.it.id)} aria-label={`${n.it.id}, ${LABEL[n.it.status]}: ${n.it.what}`}
            // one Tab stop for the whole line; the arrow keys walk along it (the list below has every failure too)
            tabIndex={k === Math.min(rove, nodes.length - 1) ? 0 : -1}
            onFocus={() => setRove(k)}
            onKeyDown={(e) => {
              const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? k + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? k - 1 : e.key === "Home" ? 0 : e.key === "End" ? nodes.length - 1 : -2;
              if (to === -2) return;
              e.preventDefault();
              const next = Math.max(0, Math.min(nodes.length - 1, to));
              (e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(".fr-node")[next])?.focus();
            }}
          >
            <i aria-hidden="true" />
            <span className="fr-tip" aria-hidden="true"><b>{n.it.id}</b> {n.it.what}</span>
          </button>
        ))}
        <p className="fr-scale" aria-hidden="true"><span>{items.length ? items[items.length - 1].post.when : ""}</span><span>{items.length ? items[0].post.when : ""}</span></p>
      </section>

      <div className="fx-tally" data-rv>
        <p><b>{total}</b> {total === 1 ? "failure" : "failures"} logged, <b>{fixed}</b> fixed. Nothing is deleted when it&apos;s fixed: the record is the point.</p>
      </div>

      <div className="fx-filters" data-rv role="group" aria-label="Filter the ledger">
        <div className="fx-row" role="group" aria-label="Status">
          <button type="button" className="pill" aria-pressed={!status} onClick={() => setStatus("")}>All<sup>{items.filter((i) => !area || i.area === area).length}</sup></button>
          {STATUS.map((s) => (
            <button key={s.key} type="button" className={`pill st-${s.key}`} aria-pressed={status === s.key} onClick={() => setStatus(status === s.key ? "" : s.key)}>
              <i className={`fx-dot is-${s.key}`} aria-hidden="true" />{s.label}<sup>{count(s.key)}</sup>
            </button>
          ))}
        </div>
        {areas.length > 1 && (
          <div className="fx-row" role="group" aria-label="Area">
            <span className="fx-lbl">Area</span>
            {areas.map(([a, n]) => (
              <button key={a} type="button" className="pill is-quiet" aria-pressed={area === a} onClick={() => setArea(area === a ? "" : a)}>{a}<sup>{n}</sup></button>
            ))}
          </div>
        )}
      </div>

      <p className="sr-only" aria-live="polite">{shown.length} {shown.length === 1 ? "failure" : "failures"} shown</p>

      {shown.length ? (
        <ol className="fx-list" ref={listRef}>
          {shown.map((i) => (
            <li key={i.id} id={i.id} className={`fx is-${i.status}${ping === i.id ? " is-ping" : ""}`}>
              <div className="fx-spine" aria-hidden="true">
                <svg viewBox="0 0 24 48" className="fx-crack">
                  <polyline points="12,0 12,14 7,19 15,25 9,31 12,34 12,48" />
                  {i.status === "fixed" && <g className="fx-staples"><line x1="4" y1="20" x2="19" y2="20" /><line x1="4" y1="26" x2="19" y2="26" /><line x1="4" y1="32" x2="19" y2="32" /></g>}
                </svg>
              </div>
              <article className="fx-body" data-challenge={`${i.id}: ${i.what}`} data-where={`Failure ${i.id}, logged in ${i.post.title}`}>
                <header className="fx-head">
                  <span className="fx-id">{i.id}</span>
                  <span className={`fx-st is-${i.status}`}><i className={`fx-dot is-${i.status}`} aria-hidden="true" />{LABEL[i.status]}</span>
                  {i.area && <button type="button" className="fx-area" onClick={() => setArea(area === i.area ? "" : i.area)} aria-label={`Show only ${i.area}`}>{i.area}</button>}
                </header>
                <h3 className="fx-what" tabIndex={-1}>{i.what}</h3>
                {(i.why || i.fix) && (
                  <dl className="fx-dl">
                    {i.why && <div><dt>Why</dt><dd>{i.why}</dd></div>}
                    {i.fix && <div><dt>{i.status === "fixed" ? "Fix" : "So far"}</dt><dd>{i.fix}</dd></div>}
                  </dl>
                )}
                <footer className="fx-foot">
                  <Link href={i.post.href} className="fx-src">Logged in <b>{i.post.title}</b>{" "}<span>{i.post.when}</span></Link>
                  {i.t >= 0 && <Link href={`${i.post.href}?t=${i.t}`} className="fx-watch">Watch it break at {fmtTime(i.t)}</Link>}
                  <span className="fx-acts">
                    {i.status !== "fixed" && (
                      <button type="button" className="fx-help" onClick={() => openChallenge({ quote: i.what, title: `${i.id}: ${i.what}`, url: `/failures#${i.id}`, where: `Failure ${i.id}, logged in ${i.post.title}`, reason: "help" })}>Help solve it</button>
                    )}
                    <button type="button" className="fx-chal" onClick={() => openChallenge({ quote: i.what, title: `${i.id}: ${i.what}`, url: `/failures#${i.id}`, where: `Failure ${i.id}, logged in ${i.post.title}`, reason: i.status === "fixed" ? "better" : "wrong" })}>
                      <Delta />Challenge this
                    </button>
                  </span>
                </footer>
              </article>
            </li>
          ))}
        </ol>
      ) : (
        <div className="fx-empty" role="status">
          <p>{status ? STATUS.find((s) => s.key === status)?.empty : "Nothing matches these filters."}</p>
          <button type="button" className="tool-btn" onClick={() => { setStatus(""); setArea(""); }}>Show every failure</button>
        </div>
      )}
    </>
  );
}
