"use client";

import { useEffect, useRef, useState } from "react";
import BbuMark from "@/components/BbuMark";
import { S } from "./state";

/*
 * Network: how the six disciplines feed the sections of the lab, drawn as a nervous system that grows
 * outward from the BBU hub as you scroll, with signals running along the lit paths.
 * Hover (or focus) a discipline to trace only its connections.
 */

const DISC = ["AI / ML", "Offensive security", "Computational physics", "Systems", "Simulation & robotics", "Hardware"];
const SECT = [
  { name: "Projects", slug: "projects" },
  { name: "Research", slug: "research" },
  { name: "Journal", slug: "journal" },
  { name: "Prometheus", slug: "prometheus", upcoming: true },
  { name: "About", slug: "about" },
];
/** Which sections each discipline shows up in. About hangs off the hub itself. */
const FEEDS: number[][] = [[0, 1, 2], [0, 1, 2], [3, 1], [0, 2], [3, 0], [0, 2]];

interface Node { x: number; y: number; r: number }
interface Edge { a: number; b: number; kind: 0 | 1 | 2; d?: number }
const SIGNAL = "31, 107, 255", BONE = "233, 231, 224";

export default function Network() {
  const sec = useRef<HTMLElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const discEls = useRef<(HTMLButtonElement | null)[]>([]);
  const sectEls = useRef<(HTMLAnchorElement | null)[]>([]);
  const hubEl = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState(-1);
  const focusRef = useRef(-1);
  focusRef.current = focus;

  useEffect(() => {
    const canvas = cvs.current!, ctx = canvas.getContext("2d")!;
    let nodes: Node[] = [], edges: Edge[] = [], w = 0, h = 0, raf = 0, on = false, last = performance.now();
    // ids: 0 hub, 1..6 disciplines, 7..11 sections, then neurons
    const D0 = 1, S0 = 7, N0 = 12;
    const pulses: { e: number[]; t: number; sp: number }[] = [];

    const layout = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const portrait = w < h, cx = w * (portrait ? 0.5 : 0.6), cy = h * (portrait ? 0.6 : 0.52);
      const s = Math.min(w, h), m = Math.max(w, h);
      const R = (k: number) => (portrait ? s * k : m * k * 0.62);
      const at = (rad: number, ang: number, squash = portrait ? 1.8 : 0.62): Node => ({ x: cx + Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad * squash, r: Math.hypot(Math.cos(ang), Math.sin(ang) * squash) * rad });
      nodes = [{ x: cx, y: cy, r: 0 }];
      DISC.forEach((_, i) => nodes.push(at(R(portrait ? 0.2 : 0.25), -Math.PI / 2 + (i / DISC.length) * Math.PI * 2 + 0.3)));
      SECT.forEach((_, i) => nodes.push(at(R(portrait ? 0.34 : 0.44), -Math.PI / 2 + (i / SECT.length) * Math.PI * 2 + 0.05)));
      // background neurons: a seeded scatter so the layout is stable across resizes
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 120; i++) {
        const ang = rnd() * Math.PI * 2, rad = R(0.08 + 0.5 * Math.sqrt(rnd()));
        const n = at(rad, ang);
        if (n.x < 8 || n.x > w - 8 || n.y < 8 || n.y > h - 8) continue;
        nodes.push(n);
      }
      const maxR = Math.max(...nodes.map((n) => n.r)) || 1;
      nodes.forEach((n) => { n.r /= maxR; });
      edges = [];
      for (let i = 0; i < DISC.length; i++) {
        edges.push({ a: 0, b: D0 + i, kind: 0 });
        FEEDS[i].forEach((sj) => edges.push({ a: D0 + i, b: S0 + sj, kind: 1 }));
      }
      edges.push({ a: 0, b: S0 + 4, kind: 1 });
      // each neuron wires to its two nearest neighbours that sit closer to the hub
      for (let i = N0; i < nodes.length; i++) {
        const near = nodes.map((n, j) => ({ j, d: Math.hypot(n.x - nodes[i].x, n.y - nodes[i].y) }))
          .filter((o) => o.j !== i && nodes[o.j].r < nodes[i].r + 0.04).sort((p, q) => p.d - q.d).slice(0, 2);
        near.forEach((o) => edges.push({ a: o.j, b: i, kind: 2 }));
      }
      edges.forEach((e) => { e.d = Math.hypot(nodes[e.b].x - nodes[e.a].x, nodes[e.b].y - nodes[e.a].y); });
      // pin the DOM labels to their nodes
      if (hubEl.current) { hubEl.current.style.left = `${cx}px`; hubEl.current.style.top = `${cy}px`; }
      discEls.current.forEach((el, i) => { if (!el) return; const n = nodes[D0 + i]; el.style.left = `${n.x}px`; el.style.top = `${n.y}px`; el.classList.toggle("l", portrait ? n.x > cx : n.x < cx); });
      sectEls.current.forEach((el, i) => { if (!el) return; const n = nodes[S0 + i]; el.style.left = `${n.x}px`; el.style.top = `${n.y}px`; el.classList.toggle("l", portrait ? n.x > cx : n.x < cx); });
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const el = sec.current;
      if (!el) return;
      const r = el.getBoundingClientRect(), vh = window.innerHeight;
      el.style.setProperty("--z", (S.reduced ? 0 : Math.min(1, Math.max(0, r.top / vh))).toFixed(4));
      const f = S.reduced ? 1 : Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh)));
      const wave = 0.08 + f * 1.3; // a faint start shows in the framed figure; the front reaches the edge a little before the section ends
      const lit = (i: number) => Math.min(1, Math.max(0, (wave - nodes[i].r) / 0.06));
      const foc = focusRef.current;
      const hot = (e: Edge) => foc < 0 || (e.kind === 0 && e.b === D0 + foc) || (e.kind === 1 && e.a === D0 + foc);

      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";
      for (const e of edges) {
        const A = nodes[e.a], B = nodes[e.b];
        const span = Math.max(0.02, B.r - A.r);
        const g = Math.min(1, Math.max(0, (wave - A.r) / span));
        if (g <= 0) continue;
        const dim = hot(e) ? 1 : 0.12;
        ctx.strokeStyle = e.kind === 0 ? `rgba(${SIGNAL}, ${0.85 * dim})` : e.kind === 1 ? `rgba(${BONE}, ${0.4 * dim})` : `rgba(${BONE}, ${(foc < 0 ? 0.11 : 0.04)})`;
        ctx.lineWidth = e.kind === 0 ? 1.6 : e.kind === 1 ? 1.1 : 0.7;
        ctx.beginPath(); ctx.moveTo(A.x, A.y);
        // labelled links bow slightly, like dendrites
        if (e.kind < 2) {
          const mx = (A.x + B.x) / 2 + (B.y - A.y) * 0.12, my = (A.y + B.y) / 2 - (B.x - A.x) * 0.12;
          const n = 20, k = Math.ceil(n * g);
          for (let s = 1; s <= k; s++) {
            const t = Math.min(g, s / n), u = 1 - t;
            ctx.lineTo(u * u * A.x + 2 * u * t * mx + t * t * B.x, u * u * A.y + 2 * u * t * my + t * t * B.y);
          }
        } else ctx.lineTo(A.x + (B.x - A.x) * g, A.y + (B.y - A.y) * g);
        ctx.stroke();
      }
      for (let i = N0; i < nodes.length; i++) {
        const a = lit(i); if (a <= 0) continue;
        ctx.fillStyle = `rgba(${BONE}, ${0.35 * a})`;
        ctx.beginPath(); ctx.arc(nodes[i].x, nodes[i].y, 1.6, 0, Math.PI * 2); ctx.fill();
      }

      // signals: run hub → discipline → section along lit paths
      if (!S.reduced && f > 0.35 && pulses.length < 26 && Math.random() < dt * 9) {
        const di = foc >= 0 ? foc : Math.floor(Math.random() * DISC.length), feeds = FEEDS[di];
        pulses.push({ e: [0, D0 + di, S0 + feeds[Math.floor(Math.random() * feeds.length)]], t: 0, sp: 0.7 + Math.random() * 0.5 });
      }
      for (let k = pulses.length - 1; k >= 0; k--) {
        const p = pulses[k]; p.t += dt * p.sp;
        if (p.t >= 2) { pulses.splice(k, 1); continue; }
        const seg = Math.floor(p.t), t = p.t - seg, A = nodes[p.e[seg]], B = nodes[p.e[seg + 1]];
        const mx = (A.x + B.x) / 2 + (B.y - A.y) * 0.12, my = (A.y + B.y) / 2 - (B.x - A.x) * 0.12, u = 1 - t;
        const x = u * u * A.x + 2 * u * t * mx + t * t * B.x, y = u * u * A.y + 2 * u * t * my + t * t * B.y;
        const grd = ctx.createRadialGradient(x, y, 0, x, y, 9);
        grd.addColorStop(0, `rgba(${seg === 0 ? "140, 180, 255" : BONE}, 0.95)`); grd.addColorStop(1, `rgba(${SIGNAL}, 0)`);
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      }

      hubEl.current?.classList.toggle("on", wave > 0.02);
      discEls.current.forEach((b, i) => b?.classList.toggle("on", lit(D0 + i) >= 1));
      sectEls.current.forEach((a, i) => a?.classList.toggle("on", lit(S0 + i) >= 1));
      if (on) raf = requestAnimationFrame(tick);
    };

    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; cancelAnimationFrame(raf); if (on) { last = performance.now(); raf = requestAnimationFrame(tick); } }, { rootMargin: "100px" });
    if (sec.current) io.observe(sec.current);
    return () => { ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section className="net" ref={sec} aria-labelledby="net-h">
      <div className="net-pin">
        <div className="net-frame">
          <canvas ref={cvs} aria-hidden="true" />
          <div className="net-hub" ref={hubEl} aria-hidden="true"><BbuMark /></div>
          {DISC.map((d, i) => (
            <button key={d} type="button" className={`net-d${focus === i ? " hot" : ""}`} ref={(el) => { discEls.current[i] = el; }}
              aria-pressed={focus === i}
              onMouseEnter={() => setFocus(i)} onMouseLeave={() => setFocus(-1)} onFocus={() => setFocus(i)} onBlur={() => setFocus(-1)}>
              {d}
            </button>
          ))}
          {SECT.map((s, i) => (
            <a key={s.slug} href={`/${s.slug}`} className="net-s" ref={(el) => { sectEls.current[i] = el; }}>
              {s.name}{s.upcoming && <small>Upcoming</small>}
            </a>
          ))}
          <span className="fig" aria-hidden="true">Fig. 02 · Connections</span>
        </div>
        <div className="net-copy">
          <span className="eyebrow">Network</span>
          <h2 id="net-h">Everything<br />connects.</h2>
          <p>Six disciplines feed the sections of the lab. Hover one to trace where it shows up.</p>
        </div>
      </div>
    </section>
  );
}
