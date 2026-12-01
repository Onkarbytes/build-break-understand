"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useExit } from "@/lib/useExit";
import { MODULES } from "@/lib/probe";
import { VERSION } from "@/lib/brand";
import { EGG_TOTAL, foundEggs } from "@/lib/eggs";
import { callsign, firstVisit, visited } from "@/lib/visits";

/*
 * Mission patch: an embroidered-style crew patch drawn on a canvas from what this visitor actually did here.
 * The probe in the middle is built part by part as modules are visited (unvisited parts are a dashed outline),
 * every easter egg found is a star, and the rim carries a random callsign and the date of the first visit.
 * All of it comes from this browser's localStorage. Download saves the canvas as a PNG.
 */

const SIZE = 1080;

function hash(s: string) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function arcText(g: CanvasRenderingContext2D, text: string, r: number, mid: number, inside: boolean) {
  const chars = [...text];
  const widths = chars.map((c) => g.measureText(c).width + 6);
  const total = widths.reduce((a, b) => a + b, 0);
  let a = mid - (inside ? -1 : 1) * (total / r) / 2;
  chars.forEach((c, i) => {
    const step = widths[i] / r;
    const at = a + (inside ? -1 : 1) * step / 2;
    g.save();
    g.translate(Math.cos(at) * r, Math.sin(at) * r);
    g.rotate(at + (inside ? -Math.PI / 2 : Math.PI / 2));
    g.fillText(c, 0, 0);
    g.restore();
    a += (inside ? -1 : 1) * step;
  });
}

function draw(cv: HTMLCanvasElement) {
  const g = cv.getContext("2d");
  if (!g) return;
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(n).trim() || f;
  const bone = v("--bone", "#E9E7E0"), ob = v("--obsidian", "#111315"), sig = v("--signal", "#1F6BFF"), sigT = v("--signal-text", "#6A9DFF"), gr = v("--graphite", "#777D80");
  const display = v("--display", "sans-serif"), mono = v("--mono", "monospace");
  const cs = callsign(), seen = new Set(visited()), eggs = foundEggs().length;
  const R = rng(hash(cs));
  const lit = (slug: string) => seen.has(slug);

  g.clearRect(0, 0, SIZE, SIZE);
  g.save();
  g.translate(SIZE / 2, SIZE / 2);

  // body of the patch: stitched rim, signal band, obsidian field
  const rOut = 520, rBand = 452, rField = 372;
  g.fillStyle = bone; g.beginPath(); g.arc(0, 0, rOut, 0, Math.PI * 2); g.fill();
  g.fillStyle = ob; g.beginPath(); g.arc(0, 0, rOut - 14, 0, Math.PI * 2); g.fill();
  g.strokeStyle = bone; g.lineWidth = 3; g.setLineDash([10, 9]); g.beginPath(); g.arc(0, 0, rOut - 28, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.fillStyle = sig; g.beginPath(); g.arc(0, 0, rBand, 0, Math.PI * 2); g.fill();
  g.fillStyle = ob; g.beginPath(); g.arc(0, 0, rField, 0, Math.PI * 2); g.fill();

  // rim text
  g.fillStyle = bone; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `700 50px ${display}`;
  arcText(g, "BUILD · BREAK · UNDERSTAND", (rOut - 14 + rBand) / 2, -Math.PI / 2, false);
  g.font = `500 32px ${mono}`;
  const since = new Date(`${firstVisit()}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).toUpperCase();
  arcText(g, `${cs} · CREW SINCE ${since}`, (rOut - 14 + rBand) / 2 - 6, Math.PI / 2, true);

  // the field, clipped to its circle
  g.save();
  g.beginPath(); g.arc(0, 0, rField, 0, Math.PI * 2); g.clip();
  // stars: one bright star per egg found, faint ones for the rest
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(233,231,224,${0.12 + R() * 0.25})`; g.beginPath(); g.arc((R() - 0.5) * 2 * rField, (R() - 0.5) * 2 * rField, 1 + R() * 1.6, 0, Math.PI * 2); g.fill(); }
  for (let i = 0; i < EGG_TOTAL; i++) {
    const a = -Math.PI * 0.95 + (i / (EGG_TOTAL - 1)) * Math.PI * 0.9 + (R() - 0.5) * 0.12, rr = rField * (0.72 + R() * 0.16);
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.9 - 10;
    if (i < eggs) star(g, x, y, 17, bone); else { g.fillStyle = "rgba(233,231,224,.22)"; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
  }
  // planet limb at the bottom, with an orbit for each module visited
  const tilt = -0.18 + R() * 0.36;
  g.fillStyle = "#16324f"; g.beginPath(); g.arc(0, rField * 1.55, rField * 1.05, 0, Math.PI * 2); g.fill();
  g.strokeStyle = sigT; g.lineWidth = 4; g.beginPath(); g.arc(0, rField * 1.55, rField * 1.05, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
  g.save(); g.rotate(tilt);
  MODULES.forEach((m, i) => {
    const on = lit(m.slug);
    g.strokeStyle = on ? sigT : "rgba(119,125,128,.35)"; g.lineWidth = on ? 3 : 2; g.setLineDash(on ? [] : [6, 10]);
    g.beginPath(); g.ellipse(0, 20, 150 + i * 30, 52 + i * 12, 0, 0, Math.PI * 2); g.stroke();
  });
  g.setLineDash([]); g.restore();
  g.restore();

  // the probe: each part solid once its module has been visited, a dashed outline until then
  g.save(); g.translate(0, -12); g.rotate(tilt * 0.5);
  const part = (slug: string, path: () => void, fill: string) => {
    const on = lit(slug);
    g.beginPath(); path();
    if (on) { g.fillStyle = fill; g.fill(); g.strokeStyle = bone; g.lineWidth = 3; g.setLineDash([]); g.stroke(); }
    else { g.strokeStyle = gr; g.lineWidth = 3; g.setLineDash([9, 8]); g.stroke(); g.setLineDash([]); }
  };
  // solar arrays (Journal)
  part("journal", () => { g.rect(-262, -34, 150, 68); g.rect(112, -34, 150, 68); }, sig);
  if (lit("journal")) { g.strokeStyle = "rgba(233,231,224,.5)"; g.lineWidth = 2; for (const s of [-1, 1]) for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(s * (112 + k * 30), -34); g.lineTo(s * (112 + k * 30), 34); g.stroke(); } }
  g.strokeStyle = bone; g.lineWidth = 4; g.beginPath(); g.moveTo(-112, 0); g.lineTo(-62, 0); g.moveTo(62, 0); g.lineTo(112, 0); g.stroke();
  // instrument boom (Research)
  part("research", () => { g.moveTo(-58, -40); g.lineTo(-150, -150); g.lineTo(-138, -162); g.lineTo(-46, -52); g.closePath(); g.rect(-176, -190, 40, 40); }, "#c9ced1");
  // high-gain antenna (Contact)
  part("contact", () => { g.ellipse(0, -132, 74, 24, 0, Math.PI, Math.PI * 2); g.closePath(); }, bone);
  g.strokeStyle = lit("contact") ? bone : gr; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -68); g.lineTo(0, -132); g.stroke();
  // propulsion (Projects)
  part("projects", () => { g.moveTo(-22, 70); g.lineTo(22, 70); g.lineTo(46, 140); g.lineTo(-46, 140); g.closePath(); }, "#8a8f93");
  if (lit("projects")) { const f = g.createLinearGradient(0, 140, 0, 230); f.addColorStop(0, sigT); f.addColorStop(1, "rgba(31,107,255,0)"); g.fillStyle = f; g.beginPath(); g.moveTo(-40, 142); g.quadraticCurveTo(0, 260, 40, 142); g.fill(); }
  // RTG (Prometheus)
  part("prometheus", () => { g.rect(64, 44, 26, 74); }, "#d9a63a");
  // bus (About)
  part("about", () => { for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; const x = Math.cos(a) * 72, y = Math.sin(a) * 72; if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); }, "#d9a63a");
  if (lit("about")) { g.strokeStyle = "rgba(17,19,21,.45)"; g.lineWidth = 2; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(-60, k * 22); g.lineTo(60, k * 22); g.stroke(); } }
  g.restore();

  // centre-bottom tag
  g.fillStyle = bone; g.font = `500 22px ${mono}`;
  g.fillText(`MISSION BBU-${VERSION}`, 0, rField - 118);
  g.fillStyle = sigT;
  g.fillText(`${seen.size}/${MODULES.length} MODULES · ${eggs}/${EGG_TOTAL} STARS`, 0, rField - 86);
  g.restore();
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string) {
  g.fillStyle = c; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.32 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}

export default function Patch() {
  const [open, setOpen] = useState(false);
  const { shown, leaving } = useExit(open);
  const [stats, setStats] = useState({ mods: 0, eggs: 0, cs: "" });
  const cv = useRef<HTMLCanvasElement>(null);
  const dlg = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    window.dispatchEvent(new CustomEvent("bbu:lock", { detail: { who: "patch", on: false } }));
    const o = opener.current; opener.current = null;
    if (o?.isConnected) o.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const on = () => {
      opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      setOpen(true);
      window.dispatchEvent(new CustomEvent("bbu:lock", { detail: { who: "patch", on: true } }));
    };
    window.addEventListener("bbu:patch", on);
    return () => window.removeEventListener("bbu:patch", on);
  }, []);

  useEffect(() => {
    if (!open) return;
    setStats({ mods: visited().length, eggs: foundEggs().length, cs: callsign() });
    let alive = true;
    (document.fonts?.ready ?? Promise.resolve()).then(() => { if (alive && cv.current) draw(cv.current); });
    dlg.current?.querySelector<HTMLElement>(".pt-dl")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab" || !dlg.current) return;
      const f = [...dlg.current.querySelectorAll<HTMLElement>("button, a")];
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => { alive = false; window.removeEventListener("keydown", key); };
  }, [open, close]);

  const download = () => {
    cv.current?.toBlob((b) => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      const a = document.createElement("a");
      a.href = url; a.download = `bbu-mission-patch-${stats.cs.toLowerCase()}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, "image/png");
  };

  return (
    <div className={`patch${leaving ? " out" : ""}`} hidden={!shown} inert={leaving} data-lenis-prevent>
      <button type="button" className="patch-scrim" aria-label="Close mission patch" tabIndex={-1} onClick={close} />
      <div className="patch-card" ref={dlg} role="dialog" aria-modal="true" aria-labelledby="patch-h">
        <canvas ref={cv} width={SIZE} height={SIZE} className="patch-cv" role="img" aria-label={`Mission patch for ${stats.cs}: ${stats.mods} of ${MODULES.length} probe modules built, ${stats.eggs} of ${EGG_TOTAL} stars.`} />
        <div className="patch-side">
          <span className="patch-eyebrow">Crew patch · {stats.cs}</span>
          <h2 id="patch-h">Your mission patch.</h2>
          <p>Drawn from what you did here. Each module you visit gets built onto the probe; each easter egg you find becomes a star. It lives in this browser only.</p>
          <ul className="patch-stats">
            <li><b>{stats.mods}</b>/{MODULES.length} modules built</li>
            <li><b>{stats.eggs}</b>/{EGG_TOTAL} stars found</li>
          </ul>
          <div className="patch-row">
            <button type="button" className="pt-dl" onClick={download}>Download PNG <i aria-hidden="true">↓</i></button>
            <button type="button" className="pt-x" onClick={close}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
