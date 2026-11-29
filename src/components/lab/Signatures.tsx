"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

/* One signature interaction per module page. Each is plain SVG/canvas: no WebGL off the landing. */

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ───────────── About · the bus: six faces, six disciplines ───────────── */

export function HexSchematic({ faces }: { faces: { name: string; note: string }[] }) {
  const [hot, setHot] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || reduced()) return;
    const id = setInterval(() => setHot((h) => (h + 1) % faces.length), 2200);
    return () => clearInterval(id);
  }, [auto, faces.length]);
  const R = 150, pts = Array.from({ length: 6 }, (_, k) => { const a = (k / 6) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * R, Math.sin(a) * R]; });
  return (
    <div className="hexspec" onMouseLeave={() => setAuto(true)}>
      <svg viewBox="-230 -230 460 460" className="hexspec-svg" aria-hidden="true">
        <circle r="205" className="ring" />
        <circle r="186" className="ring dash" />
        {pts.map((p, k) => {
          const q = pts[(k + 1) % 6], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, l = Math.hypot(mx, my);
          return (
            <g key={k} className={`face${hot === k ? " hot" : ""}`}>
              <path d={`M0 0 L${p[0]} ${p[1]} L${q[0]} ${q[1]} Z`} />
              <line x1={mx} y1={my} x2={(mx / l) * 196} y2={(my / l) * 196} />
              <text x={(mx / l) * 214} y={(my / l) * 214}>{String(k + 1).padStart(2, "0")}</text>
            </g>
          );
        })}
        <polygon points={pts.map((p) => p.join(",")).join(" ")} className="outline" />
        <circle r="26" className="core" />
        <text y="5" className="core-t">BBU</text>
      </svg>
      <ol className="hexspec-list">
        {faces.map((f, k) => (
          <li key={f.name} className={hot === k ? "hot" : ""} onMouseEnter={() => { setAuto(false); setHot(k); }} onFocus={() => { setAuto(false); setHot(k); }} tabIndex={0}>
            <span className="n">{String(k + 1).padStart(2, "0")}</span>
            <span className="t">{f.name}</span>
            <span className="d">{f.note}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ───────────── Projects · engine on the test stand (hold to fire) ───────────── */

export function TestStand() {
  const [throttle, setThrottle] = useState(0);
  const firing = useRef(false), t = useRef(0);
  useEffect(() => {
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const target = firing.current ? 1 : 0;
      t.current += (target - t.current) * Math.min(1, dt * (firing.current ? 1.6 : 3.2));
      setThrottle((v) => (Math.abs(v - t.current) > 0.004 ? t.current : v));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const on = (v: boolean) => () => { firing.current = v; };
  const pct = Math.round(throttle * 100);
  return (
    <div className="stand" style={{ ["--th" as string]: throttle.toFixed(3) }}>
      <svg viewBox="0 0 400 420" className="stand-svg" aria-hidden="true">
        <defs>
          <linearGradient id="bell" x1="0" x2="1"><stop offset="0" stopColor="#3c5a8a" /><stop offset=".45" stopColor="#b48a52" /><stop offset=".7" stopColor="#9aa3ad" /><stop offset="1" stopColor="#5e4f74" /></linearGradient>
          <radialGradient id="plume" cx=".5" cy="0" r="1"><stop offset="0" stopColor="#fff" /><stop offset=".25" stopColor="#9cc2ff" /><stop offset=".7" stopColor="#1f6bff" stopOpacity=".5" /><stop offset="1" stopColor="#1f6bff" stopOpacity="0" /></radialGradient>
        </defs>
        <path d="M40 60 H360 M70 60 V30 M330 60 V30 M120 60 L170 110 M280 60 L230 110" className="frame" />
        <rect x="165" y="100" width="70" height="40" rx="6" className="chamber" />
        <path d="M175 140 C175 190 120 230 110 270 H290 C280 230 225 190 225 140 Z" fill="url(#bell)" />
        <g className="plume">
          <ellipse cx="200" cy="300" rx="85" ry="120" fill="url(#plume)" />
          <ellipse cx="200" cy="290" rx="40" ry="80" fill="url(#plume)" className="inner" />
          {[0, 1, 2, 3].map((k) => <ellipse key={k} cx="200" cy={300 + k * 26} rx={36 - k * 5} ry="8" className="diamond" style={{ animationDelay: `${k * 0.06}s` }} />)}
        </g>
        <path d="M20 410 H380" className="frame" />
      </svg>
      <div className="stand-ctl">
        <button type="button" className="fire" onPointerDown={on(true)} onPointerUp={on(false)} onPointerLeave={on(false)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") firing.current = true; }} onKeyUp={on(false)} onBlur={on(false)}>
          Hold to fire
        </button>
        <span className="readout">Throttle <b>{String(pct).padStart(3, " ")}%</b></span>
      </div>
    </div>
  );
}

/* ───────────── Research · live instrument trace ───────────── */

export function Trace() {
  const ref = useRef<HTMLCanvasElement>(null);
  const read = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const c = ref.current!; const g = c.getContext("2d")!;
    let raf = 0, w = 0, h = 0, f = 3, a = 0.45, tf = 3, ta = 0.45, t = 0;
    const size = () => { const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); };
    size();
    const ro = new ResizeObserver(size); ro.observe(c);
    const move = (e: PointerEvent) => { const r = c.getBoundingClientRect(); tf = 1 + ((e.clientX - r.left) / r.width) * 11; ta = 0.12 + (1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))) * 0.75; };
    window.addEventListener("pointermove", move, { passive: true });
    const still = reduced();
    const tick = () => {
      t += still ? 0 : 0.016; f += (tf - f) * 0.08; a += (ta - a) * 0.08;
      g.clearRect(0, 0, w, h);
      g.strokeStyle = "rgba(233,231,224,.07)"; g.lineWidth = 1;
      for (let x = 0; x <= w; x += w / 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0; y <= h; y += h / 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      const wave = (x: number) => { const u = x / w; return Math.sin(u * f * Math.PI * 2 - t * 3) * 0.7 + Math.sin(u * f * 2.7 * Math.PI * 2 + t * 1.3) * 0.22 + Math.sin(u * 61 + t * 9) * 0.04; };
      for (const [width, alpha] of [[10, 0.08], [4, 0.25], [1.6, 1]] as const) {
        g.beginPath();
        for (let x = 0; x <= w; x += 2) { const y = h / 2 - wave(x) * a * h * 0.45; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
        g.strokeStyle = `rgba(106,157,255,${alpha})`; g.lineWidth = width; g.stroke();
      }
      if (read.current) read.current.textContent = `f ${f.toFixed(2)} · A ${a.toFixed(2)}`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("pointermove", move); };
  }, []);
  return (
    <div className="trace">
      <canvas ref={ref} aria-hidden="true" />
      <span className="trace-read" ref={read} aria-hidden="true" />
      <span className="trace-hint" aria-hidden="true">Move to tune the instrument</span>
    </div>
  );
}

/* ───────────── Journal · solar-cell calendar: one cell per day, lit by an entry ───────────── */

export function SolarCalendar({ entries, start }: { entries: { date: string; title: string; slug: string }[]; start: string }) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const weeks = 26;
  const cells = useMemo(() => {
    const byDate = new Map(entries.map((e) => [e.date, e]));
    const s = new Date(`${start}T12:00:00Z`); s.setUTCDate(s.getUTCDate() - s.getUTCDay());
    const today = new Date().toISOString().slice(0, 10);
    return Array.from({ length: weeks * 7 }, (_, i) => {
      const d = new Date(s); d.setUTCDate(s.getUTCDate() + i);
      const iso = d.toISOString().slice(0, 10);
      return { iso, entry: byDate.get(iso), today: iso === today, future: iso > today };
    });
  }, [entries, start]);
  return (
    <div className="solar">
      <div className="solar-grid" role="group" aria-label="Journal entries by day" onMouseLeave={() => setTip(null)}>
        {cells.map((c, i) => {
          const label = `${c.iso}${c.entry ? `: ${c.entry.title}` : c.future ? "" : ": no entry"}`;
          const cls = `cell${c.entry ? " lit" : ""}${c.today ? " today" : ""}${c.future ? " future" : ""}`;
          const show = (e: React.MouseEvent | React.FocusEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); setTip({ x: r.left + r.width / 2, y: r.top, text: label }); };
          return c.entry
            ? <Link key={i} href={`/journal/${c.entry.slug}`} className={cls} aria-label={label} onMouseEnter={show} onFocus={show} style={{ ["--d" as string]: `${(i % 7) * 0.03 + Math.floor(i / 7) * 0.015}s` }} />
            : <span key={i} className={cls} onMouseEnter={show} aria-hidden="true" style={{ ["--d" as string]: `${(i % 7) * 0.03 + Math.floor(i / 7) * 0.015}s` }} />;
        })}
      </div>
      {tip && <span className="solar-tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</span>}
      <div className="solar-legend"><span><i className="cell" /> No entry</span><span><i className="cell lit" /> Entry</span><span><i className="cell today" /> Today</span></div>
    </div>
  );
}

/* ───────────── Prometheus · the RTG core, warming as you get close ───────────── */

export function Core() {
  const ref = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (reduced()) svg.current?.pauseAnimations(); // hold the heat shimmer (SMIL) still
    const el = ref.current!;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect(), d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      el.style.setProperty("--heat", Math.max(0, 1 - d / (r.width * 0.9)).toFixed(3));
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return (
    <div className="core" ref={ref}>
      <svg ref={svg} viewBox="-200 -200 400 400" aria-hidden="true">
        <defs>
          <filter id="shimmer" x="-30%" y="-30%" width="160%" height="160%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012 0.04" numOctaves="2" seed="3">
              <animate attributeName="baseFrequency" dur="9s" values="0.012 0.04;0.016 0.05;0.012 0.04" repeatCount="indefinite" />
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" scale="10" />
          </filter>
          <radialGradient id="glow"><stop offset="0" stopColor="#cfe0ff" /><stop offset=".35" stopColor="#1f6bff" /><stop offset="1" stopColor="#1f6bff" stopOpacity="0" /></radialGradient>
        </defs>
        <circle r="190" fill="url(#glow)" className="halo" filter="url(#shimmer)" />
        {Array.from({ length: 8 }, (_, k) => <rect key={k} x="62" y="-5" width="96" height="10" rx="2" transform={`rotate(${k * 45})`} className="fin" />)}
        <circle r="64" className="can" />
        <circle r="64" className="band" />
        <circle r="30" className="heart" />
      </svg>
    </div>
  );
}

/* ───────────── Contact · the antenna turns to follow you ───────────── */

export function Uplink({ channels }: { channels: { label: string; detail: string; href: string }[] }) {
  const dish = useRef<SVGGElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [lock, setLock] = useState<string | null>(null);
  useEffect(() => {
    let raf = 0, ang = -20, target = -20;
    const move = (e: PointerEvent) => {
      const svg = dish.current?.ownerSVGElement; if (!svg) return;
      const r = svg.getBoundingClientRect(), cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.62;
      target = Math.max(-75, Math.min(75, (Math.atan2(e.clientX - cx, cy - e.clientY) * 180) / Math.PI));
    };
    const tick = () => { ang += (target - ang) * 0.08; dish.current?.setAttribute("transform", `rotate(${ang.toFixed(2)})`); raf = requestAnimationFrame(tick); };
    window.addEventListener("pointermove", move, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); };
  }, []);
  return (
    <div className="uplink" ref={wrap}>
      <svg viewBox="-160 -170 320 260" className="uplink-svg" aria-hidden="true">
        <path d="M-70 80 L0 10 L70 80 M-40 80 H40" className="mast" />
        <g ref={dish}>
          <path d="M-90 -20 Q0 40 90 -20" className="dish" />
          <path d="M-90 -20 L0 -110 L90 -20 M0 18 L0 -110" className="strut" />
          <circle cy="-112" r="6" className="feed" />
          <path d="M0 -118 L0 -170" className={`beam${lock ? " on" : ""}`} />
        </g>
        <circle r="7" cy="10" className="hub" />
      </svg>
      <div className="uplink-status" aria-live="polite">{lock ? <>Locked on <b>{lock}</b></> : <>Searching for a signal…</>}</div>
      <ul className="channels">
        {channels.map((c) => (
          <li key={c.label}>
            <a href={c.href} target="_blank" rel="noreferrer" onMouseEnter={() => setLock(c.label)} onMouseLeave={() => setLock(null)} onFocus={() => setLock(c.label)} onBlur={() => setLock(null)} data-magnetic>
              <span className="ch-l">{c.label}</span><span className="ch-d">{c.detail}</span><span className="ch-a" aria-hidden="true">↗</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ───────────── 404 · lost signal ───────────── */

export function Static() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, g = c.getContext("2d")!;
    const W = 320, H = 180; c.width = W; c.height = H;
    const img = g.createImageData(W, H);
    let raf = 0, roll = 0;
    const still = reduced();
    const tick = () => {
      roll = (roll + 1.5) % H;
      for (let y = 0; y < H; y++) {
        const band = Math.abs(y - roll) < 6 ? 60 : 0;
        for (let x = 0; x < W; x++) {
          const v = (Math.random() * 120 + band) | 0, i = (y * W + x) * 4;
          img.data[i] = v * 0.8; img.data[i + 1] = v * 0.85; img.data[i + 2] = v; img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      if (!still) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="static" aria-hidden="true" />;
}
