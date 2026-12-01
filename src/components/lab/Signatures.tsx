"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import ProbeDrawing from "./Drawing";
import type { DayCell } from "./stage/ArrayScene";

/*
 * One signature interaction per module page. Each is the real module of the probe, rendered in 3D with
 * the landing's materials and studio light (see ./stage), with a thin HUD layer on top in DOM.
 */

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const BusScene = dynamic(() => import("./stage/BusScene"), { ssr: false });
const EngineScene = dynamic(() => import("./stage/EngineScene"), { ssr: false });
const BoomScene = dynamic(() => import("./stage/BoomScene"), { ssr: false });
const ArrayScene = dynamic(() => import("./stage/ArrayScene"), { ssr: false });
const RtgScene = dynamic(() => import("./stage/RtgScene"), { ssr: false });
const DishScene = dynamic(() => import("./stage/DishScene"), { ssr: false });

/** Corner HUD labels on a stage, in the landing's mono style. */
function Hud({ tl, tr, bl, br }: { tl?: React.ReactNode; tr?: React.ReactNode; bl?: React.ReactNode; br?: React.ReactNode }) {
  return (
    <div className="hud3d" aria-hidden="true">
      {tl && <span className="h-tl">{tl}</span>}{tr && <span className="h-tr">{tr}</span>}
      {bl && <span className="h-bl">{bl}</span>}{br && <span className="h-br">{br}</span>}
      <i className="tick a" /><i className="tick b" /><i className="tick c" /><i className="tick d" />
    </div>
  );
}

/** Runs a callback every frame while mounted (for DOM readouts that shouldn't re-render React). */
function useTicker(fn: () => void) {
  const f = useRef(fn); f.current = fn;
  useEffect(() => { let raf = 0; const tick = () => { f.current(); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf); }, []);
}

/* ───────────── About · the bus: six faces, six disciplines ───────────── */

export function HexSchematic({ faces }: { faces: { name: string; note: string }[] }) {
  const [hot, setHot] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || reduced()) return;
    const id = setInterval(() => setHot((h) => (h + 1) % faces.length), 3200);
    return () => clearInterval(id);
  }, [auto, faces.length]);
  return (
    <div className="hexspec" onMouseLeave={() => setAuto(true)}>
      <div className="stage-frame tall" data-rv>
        <BusScene active={hot} />
        <ProbeDrawing focus="about" id="dw-about" />
        <Hud tl="Module 01 · Bus" tr={<>Face <b>{String(hot + 1).padStart(2, "0")}</b> / 06</>} bl={faces[hot].name} br="Hover a discipline to turn the bus" />
      </div>
      <ol className="hexspec-list">
        {faces.map((f, k) => (
          <li key={f.name} className={hot === k ? "hot" : ""} onMouseEnter={() => { setAuto(false); setHot(k); }} onFocus={() => { setAuto(false); setHot(k); }} onClick={() => { setAuto(false); setHot(k); }} tabIndex={0}>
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
  const throttle = useRef(0);
  const firing = useRef(false);
  const last = useRef(0);
  const read = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const stand = useRef<HTMLDivElement>(null);
  useTicker(() => {
    const now = performance.now(), dt = Math.min(0.05, (now - (last.current || now)) / 1000); last.current = now;
    const target = firing.current ? 1 : 0;
    throttle.current += (target - throttle.current) * Math.min(1, dt * (firing.current ? 1.4 : 3.5));
    if (throttle.current < 0.002) throttle.current = 0;
    const pct = Math.round(throttle.current * 100);
    if (read.current) read.current.textContent = `${String(pct).padStart(3, "\u2007")}%`;
    if (bar.current) bar.current.style.transform = `scaleX(${throttle.current.toFixed(3)})`;
    stand.current?.classList.toggle("hot", throttle.current > 0.6);
  });
  const on = (v: boolean) => () => { firing.current = v; };
  return (
    <div className="stand3d" ref={stand}>
      <div className="stage-frame wide" onPointerDown={on(true)} onPointerUp={on(false)} onPointerLeave={on(false)} onPointerCancel={on(false)}>
        <EngineScene throttle={throttle} />
        <ProbeDrawing focus="projects" id="dw-projects" />
        <Hud tl="Module 02 · Propulsion" tr="Static fire · test stand" br="Hold anywhere on the stand" />
      </div>
      <div className="stand-ctl">
        <button type="button" className="fire" onPointerDown={on(true)} onPointerUp={on(false)} onPointerLeave={on(false)} onPointerCancel={on(false)}
          onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); firing.current = true; } }} onKeyUp={on(false)} onBlur={on(false)}>
          <i aria-hidden="true" />Hold to fire
        </button>
        <div className="throttle" aria-hidden="true"><span>Throttle</span><b ref={read}>{"\u2007\u20070%"}</b><em><i ref={bar} /></em></div>
      </div>
    </div>
  );
}

/* ───────────── Research · live instrument trace ───────────── */

export function Trace() {
  const read = useRef<HTMLElement>(null);
  const tune = useRef<{ f: number; a: number } | null>(null);
  useEffect(() => { import("./stage/BoomScene").then((m) => { tune.current = m.TUNE; }); }, []);
  useTicker(() => { const t = tune.current; if (t && read.current) read.current.textContent = `f ${t.f.toFixed(2)} · A ${t.a.toFixed(2)}`; });
  return (
    <div className="stage-frame bleed trace3d">
      <BoomScene />
      <ProbeDrawing focus="research" id="dw-research" />
      <Hud tl="Module 03 · Instrument boom" tr="Simulated spectrum · waterfall of the last 56 sweeps" bl={<b ref={read}>f 3.00 · A 0.45</b>} br="Move the cursor to tune: ← → frequency · ↑ ↓ amplitude" />
    </div>
  );
}

/* ───────────── Journal · solar array: one cell per day, lit by an entry ───────────── */

const WEEKS = 28;

export function SolarCalendar({ entries, start }: { entries: { date: string; title: string; slug: string }[]; start: string }) {
  const router = useRouter();
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const days = useMemo<DayCell[]>(() => {
    const byDate = new Map(entries.map((e) => [e.date, e]));
    // begin a few weeks before the first entry so the wing reads as a calendar, not a single lit cell
    const s = new Date(`${start}T12:00:00Z`); s.setUTCDate(s.getUTCDate() - s.getUTCDay() - 7 * 3);
    const today = new Date().toISOString().slice(0, 10);
    return Array.from({ length: WEEKS * 7 }, (_, i) => {
      const d = new Date(s); d.setUTCDate(s.getUTCDate() + i);
      const iso = d.toISOString().slice(0, 10), e = byDate.get(iso);
      return { iso, title: e?.title, slug: e?.slug, today: iso === today, future: iso > today };
    });
  }, [entries, start]);
  const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <div className="solar3d" role="group" aria-label="Journal entries by day">
      <div className="stage-frame bleed" onMouseLeave={() => setTip(null)}>
        <ArrayScene
          days={days}
          onHover={(i, x, y) => setTip(i === null ? null : { x, y, text: `${fmt(days[i].iso)}${days[i].title ? ` · ${days[i].title}` : days[i].future ? " · ahead" : " · no entry"}` })}
          onPick={(i) => { const d = days[i]; if (d.slug) router.push(`/journal/${d.slug}`); }}
        />
        <Hud tl="Module 04 · Solar arrays" tr={`${WEEKS} weeks · one cell per day`} br="Hover a cell · click a lit one to read it" />
      </div>
      {tip && <span className="solar-tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</span>}
      <div className="solar-flat" aria-hidden="true">
        {days.map((d) => {
          const cls = `sf${d.slug ? " lit" : ""}${d.today ? " today" : ""}${d.future ? " future" : ""}`;
          const label = `${fmt(d.iso)}${d.title ? ` · ${d.title}` : ""}`;
          return d.slug ? <Link key={d.iso} href={`/journal/${d.slug}`} className={cls} title={label} tabIndex={-1} /> : <i key={d.iso} className={cls} title={label} />;
        })}
      </div>
      <div className="solar-legend"><span><i className="sw" /> No entry</span><span><i className="sw lit" /> Entry</span><span><i className="sw today" /> Today</span><span><i className="sw future" /> Ahead</span></div>
      <ul className="sr-only">{entries.map((e) => <li key={e.slug}><Link href={`/journal/${e.slug}`}>{fmt(e.date)}: {e.title}</Link></li>)}</ul>
    </div>
  );
}

/* ───────────── Prometheus · the RTG core, warming as you get close ───────────── */

export function Core() {
  const read = useRef<HTMLElement>(null);
  const mod = useRef<{ HEAT: { v: number }; IGNITE: { n: number } } | null>(null);
  useEffect(() => { import("./stage/RtgScene").then((m) => { mod.current = m; }); }, []);
  useTicker(() => { const h = mod.current?.HEAT; if (h && read.current) read.current.textContent = `${Math.round(h.v * 100)}%`; });
  return (
    <div className="stage-frame tall core3d" data-rv onPointerDown={() => { if (mod.current) mod.current.IGNITE.n++; }}>
      <RtgScene />
      <ProbeDrawing focus="prometheus" id="dw-prometheus" />
      <Hud tl="Module 05 · RTG power core" tr="Upcoming · a toy model, 5,000 particles" bl={<>Core heat <b ref={read}>0%</b></>} br="Get close to heat it · click to ignite" />
    </div>
  );
}

/* ───────────── Contact · the antenna turns to follow you ───────────── */

const HELLO: [string, string][] = [["H", "...."], ["E", "."], ["L", ".-.."], ["L", ".-.."], ["O", "---"]];

export function Uplink({ channels }: { channels: { label: string; detail: string; href: string }[] }) {
  const [lock, setLock] = useState<string | null>(null);
  // touch screens can't hover a channel, so the dish keys its hello to Earth on its own there
  const [touch, setTouch] = useState(false);
  useEffect(() => { setTouch(window.matchMedia("(hover: none)").matches); }, []);
  const link = useRef<{ state: number; letter: number } | null>(null);
  const letters = useRef<(HTMLElement | null)[]>([]);
  const status = useRef<HTMLElement>(null);
  useEffect(() => { import("./stage/DishScene").then((m) => { link.current = m.LINK; }); }, []);
  useTicker(() => {
    const l = link.current; if (!l) return;
    letters.current.forEach((el, i) => { if (el) el.dataset.s = l.state < 2 ? "" : i === l.letter ? "on" : l.letter < 0 || i < l.letter ? "sent" : ""; });
    if (status.current) status.current.textContent = l.state === 0 ? "Searching" : l.state === 1 ? "Acquiring Earth" : "Transmitting";
  });
  return (
    <div className="uplink">
      <div className="stage-frame tall">
        <DishScene locked={!!lock || touch} />
        <ProbeDrawing focus="contact" id="dw-contact" />
        <Hud tl="Module 06 · High-gain antenna" tr={<><b ref={status}>Searching</b>{lock && <> · {lock}</>}</>}
          bl={<span className="morse" aria-hidden="true">{HELLO.map(([c, m], i) => <span key={i} ref={(el) => { letters.current[i] = el; }}><b>{c}</b><i>{m}</i></span>)}</span>}
          br={lock || touch ? "Keying HELLO to Earth" : "It follows your cursor"} />
      </div>
      <div className="uplink-side">
        <div className="uplink-status" aria-live="polite">{lock ? <>Link to Earth via <b>{lock}</b></> : <>Pick a channel to point the dish home</>}</div>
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
