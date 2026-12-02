"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Delta from "@/components/Delta";
import { fmtTime } from "@/lib/timestamps";
import { useExit } from "@/lib/useExit";
import {
  CHALLENGE, REASONS, githubSearchUrl, githubUrl, openChallenge, reportBody, reportId,
  type ChallengeTarget, type Reason, type Report,
} from "@/lib/challenge";

/*
 * "Challenge this": the composer, and the button that appears when text is selected inside [data-challenge].
 * Engineering drawings mark a disputed or revised area with a revision cloud and a delta; so does this. The
 * selected words stay lit on the page inside a cloud while the report is written, and the report goes to GitHub
 * from the visitor's own account. Nothing is stored or sent by this site.
 */

/** A revision cloud: scalloped outline around a w x h box, drawn clockwise so every arc bulges outward. */
export function cloudPath(w: number, h: number, s = 18) {
  const nx = Math.max(2, Math.round(w / s)), ny = Math.max(1, Math.round(h / s));
  const pts: [number, number][] = [];
  for (let i = 0; i < nx; i++) pts.push([(w * i) / nx, 0]);
  for (let i = 0; i < ny; i++) pts.push([w, (h * i) / ny]);
  for (let i = 0; i < nx; i++) pts.push([w - (w * i) / nx, h]);
  for (let i = 0; i < ny; i++) pts.push([0, h - (h * i) / ny]);
  let d = `M0,0`;
  for (let i = 1; i <= pts.length; i++) {
    const [x, y] = pts[i % pts.length], [px, py] = pts[i - 1];
    const r = (Math.hypot(x - px, y - py) * 0.56).toFixed(1);
    d += `A${r},${r} 0 0 1 ${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return `${d}Z`;
}

type Box = { x: number; y: number; w: number; h: number };
const PAD = 10;

/** Bounding box of a range in the viewport, padded; null when it's off screen or gone. */
function boxOf(range: Range): Box | null {
  const rs = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
  if (!rs.length) return null;
  const x0 = Math.min(...rs.map((r) => r.left)), y0 = Math.min(...rs.map((r) => r.top));
  const x1 = Math.max(...rs.map((r) => r.right)), y1 = Math.max(...rs.map((r) => r.bottom));
  return { x: x0 - PAD, y: y0 - PAD, w: x1 - x0 + PAD * 2, h: y1 - y0 + PAD * 2 };
}

export default function Challenge() {
  const [open, setOpen] = useState(false);
  const { shown, leaving } = useExit(open, 220);
  const [t, setT] = useState<ChallengeTarget>({ title: "", url: "/" });
  const [quote, setQuote] = useState("");
  const [reason, setReason] = useState<Reason>("wrong");
  const [arg, setArg] = useState("");
  const [src, setSrc] = useState("");
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState(false);
  const [spot, setSpot] = useState<Box | null>(null);
  const [qBox, setQBox] = useState<{ w: number; h: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const qWrap = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  // drafts survive closing, per report number, until the page is left
  const drafts = useRef(new Map<string, { arg: string; src: string; reason: Reason }>());

  const id = reportId(t.url, quote);
  const report: Report = { ...t, quote, id, reason, argument: arg, source: src };

  const close = useCallback(() => {
    setOpen(false);
    document.documentElement.classList.remove("challenging");
    window.dispatchEvent(new CustomEvent("bbu:lock", { detail: { who: "challenge", on: false } }));
    const o = opener.current; opener.current = null;
    if (o?.isConnected) o.focus({ preventScroll: true });
  }, []);

  // keep the draft for this report number
  useEffect(() => { if (open && (arg || src)) drafts.current.set(id, { arg, src, reason }); }, [open, id, arg, src, reason]);

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<ChallengeTarget>).detail;
      if (!d) return;
      opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      const q = (d.quote ?? "").replace(/\s+/g, " ").trim().slice(0, 1200);
      const prev = drafts.current.get(reportId(d.url, q));
      setT(d); setQuote(q);
      setReason(prev?.reason ?? d.reason ?? "wrong"); setArg(prev?.arg ?? ""); setSrc(prev?.src ?? "");
      setCopied(false); setSent(false);
      let box = d.range ? boxOf(d.range) : null;
      // on wide screens the drawer sits on the right: slide the page left until the clouded words clear it
      const root = document.documentElement;
      let shift = 0;
      if (box && window.innerWidth > 640) {
        const edge = window.innerWidth - Math.min(492, window.innerWidth - 24) - 12 - 28;
        if (box.x + box.w > edge) shift = -Math.max(0, Math.min(box.x + box.w - edge, box.x - 24));
        box = { ...box, x: box.x + shift };
      }
      root.style.setProperty("--chal-shift", `${Math.round(shift)}px`);
      setSpot(box);
      setOpen(true);
      root.classList.add("challenging");
      window.dispatchEvent(new CustomEvent("bbu:lock", { detail: { who: "challenge", on: true } }));
    };
    window.addEventListener("bbu:challenge", on);
    return () => window.removeEventListener("bbu:challenge", on);
  }, []);

  // the cloud on the page follows the selected words if the page scrolls or reflows underneath
  useEffect(() => {
    const range = t.range;
    if (!open || !range) return;
    let raf = 0;
    const follow = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setSpot(boxOf(range))); };
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", follow); window.removeEventListener("resize", follow); };
  }, [open, t.range]);

  // the cloud in the composer is sized to the claim box
  useLayoutEffect(() => {
    const el = qWrap.current;
    if (!open || !el) return;
    const ro = new ResizeObserver(() => setQBox({ w: el.offsetWidth, h: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  // focus, Escape and a focus trap while open
  useEffect(() => {
    if (!open) return;
    const first = card.current?.querySelector<HTMLElement>(quote ? "#chal-arg" : "#chal-q");
    first?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab" || !card.current) return;
      const f = [...card.current.querySelectorAll<HTMLElement>("a[href], button, textarea, input:not([type=radio]), input[type=radio]:checked")].filter((x) => !x.hasAttribute("disabled"));
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // focus once per opening, not on every keystroke in the claim
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, close]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(reportBody(report)); setCopied(true); setTimeout(() => setCopied(false), 2200); }
    catch { setCopied(false); }
  };

  // nothing is rendered until the first challenge: the report depends on this browser's address and date
  if (!shown) return null;
  const hint = REASONS.find((r) => r.key === reason)?.hint ?? "";
  const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  return (
    <div className={`chal${leaving ? " out" : ""}${spot ? " has-spot" : ""}`} inert={leaving} data-lenis-prevent>
      <button type="button" className="chal-scrim" aria-label="Close the challenge" tabIndex={-1} onClick={close} />
      {spot && (
        <div className="chal-spot" aria-hidden="true" style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }}>
          <svg width={spot.w} height={spot.h} viewBox={`0 0 ${spot.w} ${spot.h}`}><path d={cloudPath(spot.w, spot.h)} pathLength={1} /></svg>
          <span className="chal-tag"><Delta />{id}</span>
        </div>
      )}
      <div className="chal-card" ref={card} role="dialog" aria-modal="true" aria-labelledby="chal-h" aria-describedby="chal-lede">
        <header className="chal-top">
          <span className="chal-no"><Delta />Anomaly report <b>{id}</b></span>
          <button type="button" className="chal-x" onClick={close}>Close <kbd>Esc</kbd></button>
        </header>

        <h2 id="chal-h">Challenge this.</h2>
        <p id="chal-lede" className="chal-lede">If something here is wrong, unproven or done the hard way, say so in public. Challenges get answered in the open, and fixes land on the site.</p>

        <div className="chal-claim">
          <label htmlFor="chal-q" className="chal-lbl">The claim</label>
          <div className="chal-cloud" ref={qWrap}>
            {qBox && <svg aria-hidden="true" width={qBox.w} height={qBox.h} viewBox={`0 0 ${qBox.w} ${qBox.h}`}><path d={cloudPath(qBox.w, qBox.h, 16)} pathLength={1} /></svg>}
            <textarea
              id="chal-q" rows={quote ? Math.min(5, Math.ceil(quote.length / 46)) : 2} value={quote} maxLength={1200}
              placeholder="Paste the sentence, or leave it empty for the whole page."
              onChange={(e) => setQuote(e.target.value)}
            />
          </div>
          <p className="chal-where">On <b>{t.title || "this page"}</b>{t.where ? <> · {t.where}</> : null}</p>
        </div>

        <fieldset className="chal-why">
          <legend className="chal-lbl">What&apos;s the problem?</legend>
          <div className="chal-rs">
            {REASONS.map((r) => (
              <label key={r.key} className={`chal-r${reason === r.key ? " is-on" : ""}`}>
                <input type="radio" name="chal-reason" value={r.key} checked={reason === r.key} onChange={() => setReason(r.key)} />
                <span>{r.label}</span>
              </label>
            ))}
          </div>
          <p className="chal-hint" aria-live="polite">{hint}</p>
        </fieldset>

        <label htmlFor="chal-arg" className="chal-lbl">Your case</label>
        <textarea id="chal-arg" className="chal-in" rows={5} value={arg} maxLength={3000} onChange={(e) => setArg(e.target.value)}
          placeholder={reason === "help" ? "What you'd do, and what you've done like it before." : "What's actually true, or what would work better, and how you know."} />
        <label htmlFor="chal-src" className="chal-lbl">Evidence <span>optional</span></label>
        <input id="chal-src" className="chal-in" type="text" value={src} maxLength={400} onChange={(e) => setSrc(e.target.value)} placeholder="A link, a paper, a measurement" autoComplete="off" />

        <div className="chal-acts">
          <a className="chal-go" href={githubUrl(report)} target="_blank" rel="noopener noreferrer" onClick={() => setSent(true)}>
            {sent ? "Opened on GitHub. Open again" : "Post it on GitHub"} <span aria-hidden="true">↗</span>
          </a>
          <button type="button" className="chal-copy" onClick={copy}>{copied ? "Copied" : "Copy report"}</button>
          <span className="sr-only" role="status">{copied ? "Report copied as Markdown." : sent ? "GitHub opened in a new tab with the report filled in." : ""}</span>
        </div>
        <p className="chal-fine">
          Nothing is sent from this site. GitHub opens with the report filled in, and you post it from your own account (a free one is enough).
          {" "}<a href={githubSearchUrl(id)} target="_blank" rel="noopener noreferrer">See if {id} is already open</a>.
        </p>

        <dl className="chal-block" aria-label="Report details">
          <div><dt>Report</dt><dd>{id}</dd></div>
          <div><dt>Date</dt><dd>{today}</dd></div>
          <div><dt>Goes to</dt><dd>{CHALLENGE.github === "discussions" ? "GitHub Discussions" : "GitHub Issues"}</dd></div>
        </dl>
      </div>
    </div>
  );
}

/** A copy of the range grown to whole words at both ends, so the quote (and its text-fragment link) never cuts a word. */
function toWords(range: Range) {
  const r = range.cloneRange();
  const word = /[\p{L}\p{N}'’_-]/u;
  if (r.startContainer.nodeType === 3) {
    const t = r.startContainer.textContent ?? "";
    let i = r.startOffset;
    while (i > 0 && word.test(t[i - 1])) i--;
    r.setStart(r.startContainer, i);
  }
  if (r.endContainer.nodeType === 3) {
    const t = r.endContainer.textContent ?? "";
    let i = r.endOffset;
    while (i < t.length && word.test(t[i])) i++;
    r.setEnd(r.endContainer, i);
  }
  return r;
}

/**
 * Select words inside [data-challenge] and a "Challenge this" button appears next to them. The host's
 * data-challenge is the title the report uses (empty: the page title), data-where says which part.
 */
export function ChallengeSelect() {
  const [at, setAt] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const cur = useRef<{ text: string; range: Range; host: HTMLElement } | null>(null);

  useEffect(() => {
    let raf = 0;
    const place = () => {
      const c = cur.current;
      if (!c) { setAt(null); return; }
      const r = c.range.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) { setAt(null); return; }
      const below = window.matchMedia("(pointer: coarse)").matches || r.top < 70;
      setAt({ x: Math.max(90, Math.min(window.innerWidth - 90, r.left + r.width / 2)), y: below ? r.bottom + 10 : r.top - 10, below });
    };
    const read = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount || document.documentElement.classList.contains("challenging")) { cur.current = null; setAt(null); return; }
        const range = sel.getRangeAt(0);
        const node = range.commonAncestorContainer;
        const host = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-challenge]");
        if (!host || host.closest("input, textarea, [contenteditable]")) { cur.current = null; setAt(null); return; }
        const snapped = toWords(range);
        const text = snapped.toString().replace(/\s+/g, " ").trim();
        if (text.length < 4) { cur.current = null; setAt(null); return; }
        cur.current = { text, range: snapped, host };
        place();
      });
    };
    const clear = () => { const s = window.getSelection(); if (!s || s.isCollapsed) { cur.current = null; setAt(null); } };
    const scroll = () => { if (cur.current) { cancelAnimationFrame(raf); raf = requestAnimationFrame(place); } };
    document.addEventListener("pointerup", read);
    document.addEventListener("keyup", read);
    document.addEventListener("selectionchange", clear);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointerup", read);
      document.removeEventListener("keyup", read);
      document.removeEventListener("selectionchange", clear);
      window.removeEventListener("scroll", scroll);
    };
  }, []);

  if (!at) return null;
  const go = () => {
    const c = cur.current;
    if (!c) return;
    const title = c.host.dataset.challenge || document.title.replace(/\s*·\s*BBU\s*$/, "");
    // a line of a video log: the report points at that moment of the video
    const start = c.range.startContainer;
    const line = (start instanceof Element ? start : start.parentElement)?.closest<HTMLElement>(".tlog-line[data-t]");
    const t = line ? Number(line.dataset.t) : NaN;
    openChallenge({
      quote: c.text, title, range: c.range,
      url: Number.isNaN(t) ? window.location.pathname : `${window.location.pathname}?t=${t}`,
      where: Number.isNaN(t) ? c.host.dataset.where || undefined : `Video at ${fmtTime(t)}`,
    });
    cur.current = null; setAt(null);
  };
  return (
    <button
      type="button" className={`chal-pop${at.below ? " is-below" : ""}`} style={{ left: at.x, top: at.y }}
      onPointerDown={(e) => e.preventDefault()} onClick={go}
    >
      <Delta />Challenge this
    </button>
  );
}
