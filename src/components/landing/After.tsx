"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import BbuMark from "@/components/BbuMark";
import { S } from "./state";
import { SOCIALS } from "@/lib/socials";
import { VERSION } from "@/lib/brand";
import Assembly from "./Assembly";
import Network from "./Network";
import type { Teaser } from "./Landing";
import { FooterTools } from "@/components/lab/Shell";

/*
 * Everything below the probe sequence. Scroll-driven, no animation library:
 * one rAF loop reads element positions (Lenis drives the scroll) and writes styles directly.
 *   Ribbon      curved telemetry band whose text runs faster with scroll speed
 *   Manifesto   pinned paragraph that "inks in" letter by letter, with stickers popping at milestones
 *   Stack       pinned statement revealed one word at a time
 *   Trajectory  a flight path drawn by scroll through the six disciplines, with a probe riding the tip
 *   Log         FAQ as a transmission log: ask a question, BBU types back
 *   Sign-off    footer
 * Copy rule: nothing invented. No projects, numbers or claims that aren't true today.
 */

const RIBBON = "Build ✦ Break ✦ Understand ✦ AI / ML ✦ Offensive security ✦ Computational physics ✦ Systems ✦ Simulation & robotics ✦ Hardware ✦ ";

const MANIFESTO =
  "BBU is an independent engineering journey, kept in public. Things get built to learn how they work, broken on purpose to find where they fail, and written up so the understanding outlasts the project. Failures included.";
/** Stickers sit just outside the paragraph (above or below it) so they never cover a word. */
const STICKERS = [
  { at: 0.3, text: "No black boxes", pos: "tr", r: -6 },
  { at: 0.6, text: "Failures logged", pos: "bl", r: 5 },
  { at: 0.88, text: "Show the working", pos: "br", r: -3 },
];

const STACK = ["Nothing", "here", "is", "finished.", "That's", "the", "point."];

type Glyph = "net" | "lock" | "orbit" | "stack" | "arm" | "chip";
const DISCIPLINES: { name: string; note: string; glyph: Glyph }[] = [
  { name: "AI / ML", note: "Models trained, probed and taken apart until their behaviour makes sense.", glyph: "net" },
  { name: "Offensive security", note: "Systems attacked on purpose, to learn how they actually fail.", glyph: "lock" },
  { name: "Computational physics", note: "Equations turned into code, then checked against reality.", glyph: "orbit" },
  { name: "Systems", note: "The layers underneath: operating systems, networks, the plumbing.", glyph: "stack" },
  { name: "Simulation & robotics", note: "Worlds simulated first, machines built second.", glyph: "arm" },
  { name: "Hardware", note: "Circuits and boards, because software eventually touches metal.", glyph: "chip" },
];

const FAQ = [
  { q: "What is BBU?", a: "Build. Break. Understand. An independent engineering and research journey across AI, security, physics, systems, robotics and hardware, documented as it happens." },
  { q: "Is any of this finished?", a: "No, and it isn't meant to be. Work shows up here while it's in progress, including the parts that broke." },
  { q: "Where are the projects?", a: "Being written up. Nothing goes on this site until it's real, so the list starts short and grows." },
  { q: "What's Prometheus?", a: "The first big project: computational science and simulation. It hasn't started yet, so it's labelled upcoming everywhere." },
  { q: "Why a space probe?", a: "A probe is built from modules, gets hit by things nobody planned for, and only makes sense once you can see every part. Same idea as the lab." },
  { q: "Can I collaborate?", a: "Yes. Challenge the work, share what you know, or propose something to build together. The antenna on the probe is the way in." },
];

/** Flight path in a 1000 × 3000 design space; scaled to the section on layout. */
const PATH: number[][] = [
  [820, 0],
  [820, 160, 980, 260, 760, 330], [520, 410, 260, 330, 300, 470], [330, 590, 520, 560, 470, 470], [420, 380, 160, 560, 230, 760],
  [300, 960, 760, 860, 760, 1060], [760, 1220, 560, 1260, 600, 1160], [640, 1060, 860, 1240, 700, 1420], [520, 1620, 200, 1500, 260, 1700],
  [320, 1900, 700, 1820, 760, 2000], [820, 2180, 440, 2160, 480, 2060], [520, 1960, 760, 2300, 560, 2440], [360, 2580, 160, 2560, 240, 2760],
  [300, 2900, 600, 2920, 640, 3000],
];
/** Where each discipline sits along the path, as design-space y. */
const WAYPOINT_Y = [330, 760, 1200, 1700, 2120, 2620];

function pathD(w: number, h: number) {
  const sx = w / 1000, sy = h / 3000;
  const f = (x: number, y: number) => `${(x * sx).toFixed(1)} ${(y * sy).toFixed(1)}`;
  return PATH.map((s, i) => (i === 0 ? `M ${f(s[0], s[1])}` : `C ${f(s[0], s[1])}, ${f(s[2], s[3])}, ${f(s[4], s[5])}`)).join(" ");
}

function GlyphIcon({ g }: { g: Glyph }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 32 32" className="glyph" aria-hidden="true">
      {g === "net" && <g {...common}><circle cx="6" cy="9" r="2.5" /><circle cx="6" cy="23" r="2.5" /><circle cx="16" cy="16" r="2.5" /><circle cx="26" cy="9" r="2.5" /><circle cx="26" cy="23" r="2.5" /><path d="M8.3 10.2 13.8 14.8M8.3 21.8l5.5-4.6M18.2 14.8l5.5-4.6M18.2 17.2l5.5 4.6" /></g>}
      {g === "lock" && <g {...common}><rect x="7" y="14" width="18" height="13" rx="2" /><path d="M11 14v-4a5 5 0 0 1 10 0v4" /><path d="M16 19v3" /></g>}
      {g === "orbit" && <g {...common}><circle cx="16" cy="16" r="3" /><ellipse cx="16" cy="16" rx="13" ry="5.5" /><ellipse cx="16" cy="16" rx="13" ry="5.5" transform="rotate(60 16 16)" /><ellipse cx="16" cy="16" rx="13" ry="5.5" transform="rotate(-60 16 16)" /></g>}
      {g === "stack" && <g {...common}><path d="M16 5 28 11 16 17 4 11Z" /><path d="M4 16l12 6 12-6M4 21l12 6 12-6" /></g>}
      {g === "arm" && <g {...common}><path d="M5 27h12M9 27v-4l6-8 8 3" /><circle cx="15" cy="15" r="2" /><circle cx="9" cy="23" r="2" /><path d="M23 18l3-4M23 18l4 1" /></g>}
      {g === "chip" && <g {...common}><rect x="9" y="9" width="14" height="14" rx="1.5" /><rect x="13" y="13" width="6" height="6" /><path d="M12 9V5M16 9V5M20 9V5M12 27v-4M16 27v-4M20 27v-4M9 12H5M9 16H5M9 20H5M27 12h-4M27 16h-4M27 20h-4" /></g>}
    </svg>
  );
}

/** Small probe silhouette that rides the tip of the trajectory. */
function Rider() {
  return (
    <svg viewBox="-20 -12 40 24" aria-hidden="true">
      <rect x="-18" y="-3" width="11" height="6" rx="0.6" fill="var(--signal)" />
      <rect x="7" y="-3" width="11" height="6" rx="0.6" fill="var(--signal)" />
      <path d="M-7 0h3M4 0h3" stroke="var(--bone)" strokeWidth="1.2" />
      <path d="M-4 -5 0 -7 4 -5 4 5 0 7 -4 5Z" fill="#d9a63a" />
      <path d="M-3 -8.5a3 2 0 0 0 6 0" stroke="var(--bone)" strokeWidth="1.2" fill="none" />
    </svg>
  );
}

const KIND_LABEL: Record<string, string> = { journal: "Journal", projects: "Project", research: "Research" };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export default function After({ onContact, latest = [] }: { onContact: () => void; latest?: Teaser[] }) {
  const root = useRef<HTMLDivElement>(null);
  const ribbonText = useRef<SVGTextPathElement>(null);
  const manifesto = useRef<HTMLElement>(null);
  const stack = useRef<HTMLElement>(null);
  const traj = useRef<HTMLElement>(null);
  const trajSvg = useRef<SVGSVGElement>(null);
  const trajPath = useRef<SVGPathElement>(null);
  const trajGhost = useRef<SVGPathElement>(null);
  const rider = useRef<HTMLDivElement>(null);
  const wps = useRef<(HTMLDivElement | null)[]>([]);
  const faq = useRef<HTMLElement>(null);

  // the scroll loop
  useEffect(() => {
    const rootEl = root.current!;
    const chars = Array.from(manifesto.current!.querySelectorAll<HTMLElement>(".ch"));
    const charState = new Int8Array(chars.length).fill(-1);
    const stickers = Array.from(manifesto.current!.querySelectorAll<HTMLElement>(".sticker"));
    const words = Array.from(stack.current!.querySelectorAll<HTMLElement>(".w"));
    let geo = { L: 1, wpLen: [] as number[], w: 0, h: 0 };
    let ribbonOff = 0, segLen = 0, raf = 0, last = performance.now();

    const layout = () => {
      const svg = trajSvg.current, path = trajPath.current, ghost = trajGhost.current, sec = traj.current;
      if (!svg || !path || !ghost || !sec) return;
      const w = sec.clientWidth, h = sec.clientHeight;
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      const d = pathD(w, h);
      path.setAttribute("d", d); ghost.setAttribute("d", d);
      const L = path.getTotalLength();
      path.style.strokeDasharray = `${L}`;
      // waypoint = first point along the path that reaches the target height
      const wpLen = WAYPOINT_Y.map((ty) => {
        const target = (ty / 3000) * h;
        for (let l = 0; l <= L; l += 6) if (path.getPointAtLength(l).y >= target) return l;
        return L;
      });
      wpLen.forEach((l, i) => {
        const el = wps.current[i]; if (!el) return;
        const p = path.getPointAtLength(l);
        el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
        const flip = p.x > w * 0.5;
        el.classList.toggle("flip", flip);
        el.style.setProperty("--room", `${Math.max(180, (flip ? p.x : w - p.x) - 48)}px`);
      });
      geo = { L, wpLen, w, h };
      const t = ribbonText.current;
      if (t) segLen = (t.getComputedTextLength?.() ?? 0) / 4;
    };
    layout();
    const ro = new ResizeObserver(layout);
    if (traj.current) ro.observe(traj.current);
    document.fonts?.ready.then(layout);

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      // refs are detached a moment before the effect cleanup runs when leaving the page
      if (!manifesto.current || !stack.current || !traj.current) { raf = requestAnimationFrame(tick); return; }
      const vh = window.innerHeight;
      const red = S.reduced;

      // ribbon: baseline drift plus scroll speed
      if (ribbonText.current && segLen > 0) {
        ribbonOff += red ? 0 : (40 + Math.min(900, Math.abs(S.scrollV) * 60)) * dt * (S.scrollV < -0.5 ? -1 : 1);
        ribbonOff = ((ribbonOff % segLen) + segLen) % segLen;
        ribbonText.current.setAttribute("startOffset", `${-ribbonOff}`);
      }

      // manifesto ink: a signal-blue front sweeps through the letters
      const m = manifesto.current!.getBoundingClientRect();
      const fm = red ? 1 : clamp01(-m.top / Math.max(1, m.height - vh));
      const front = fm * (chars.length + 14);
      for (let i = 0; i < chars.length; i++) {
        const d = front - i, st = d <= 0 ? 0 : d < 14 ? 1 : 2;
        if (st !== charState[i]) { charState[i] = st; chars[i].className = st === 0 ? "ch" : st === 1 ? "ch hot" : "ch lit"; }
      }
      stickers.forEach((el, i) => el.classList.toggle("on", fm >= STICKERS[i].at));

      // statement stack: one word per step
      const s = stack.current!.getBoundingClientRect();
      const fs = red ? 1 : clamp01(-s.top / Math.max(1, s.height - vh));
      const shown = 1 + Math.floor(fs * (words.length - 0.4)); // first word up on arrival, so the pinned screen is never empty
      words.forEach((el, i) => el.classList.toggle("on", i < shown));

      // trajectory: drawn up to a line 62% down the viewport
      const t = traj.current!.getBoundingClientRect();
      if (t.top < vh && t.bottom > 0 && trajPath.current) {
        const ft = red ? 1 : clamp01((vh * 0.62 - t.top) / t.height);
        // map the viewport line to a length along the path, piecewise between waypoints (the path loops, so y alone is ambiguous)
        const yLine = ft * geo.h;
        const ky = [0, ...WAYPOINT_Y.map((y) => (y / 3000) * geo.h), geo.h], kl = [0, ...geo.wpLen, geo.L];
        let drawn = geo.L;
        for (let i = 0; i < ky.length - 1; i++) if (yLine <= ky[i + 1]) { drawn = kl[i] + (kl[i + 1] - kl[i]) * clamp01((yLine - ky[i]) / Math.max(1, ky[i + 1] - ky[i])); break; }
        trajPath.current.style.strokeDashoffset = `${geo.L - drawn}`;
        const p = trajPath.current.getPointAtLength(drawn), q = trajPath.current.getPointAtLength(Math.min(geo.L, drawn + 2));
        if (rider.current) {
          rider.current.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) rotate(${Math.atan2(q.y - p.y, q.x - p.x)}rad)`;
          rider.current.style.opacity = drawn > 4 && drawn < geo.L - 4 ? "1" : "0";
        }
        geo.wpLen.forEach((l, i) => wps.current[i]?.classList.toggle("on", drawn >= l - 1));
      }

      // the probe sequence hides once this content covers it
      const past = rootEl.getBoundingClientRect().top < vh * 0.35;
      if (past !== S.past) { S.past = past; document.body.classList.toggle("past", past); }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    // one-shot reveals, and the light theme for the log + footer
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) e.target.classList.add("in"); }), { threshold: 0.25 });
    rootEl.querySelectorAll(".rv").forEach((el) => io.observe(el));
    const light = new IntersectionObserver(([e]) => {
      rootEl.classList.toggle("light", e.isIntersecting);
      document.body.classList.toggle("on-light", e.isIntersecting); // the fixed nav goes opaque over bone
    }, { rootMargin: "0px 0px -45% 0px" });
    if (faq.current) light.observe(faq.current);

    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); light.disconnect(); document.body.classList.remove("past", "on-light"); S.past = false; };
  }, []);

  return (
    <div className="after" ref={root}>
      {/* ---------- telemetry ribbon ---------- */}
      <div className="ribbon" aria-hidden="true">
        <svg viewBox="0 0 1600 360" preserveAspectRatio="none">
          <path id="ribbon-path" d="M -100 250 C 300 120, 700 330, 1000 190 S 1500 90, 1700 170" />
          <path className="band" d="M -100 250 C 300 120, 700 330, 1000 190 S 1500 90, 1700 170" />
          <text>
            <textPath ref={ribbonText} href="#ribbon-path" startOffset="0">{RIBBON.repeat(4)}</textPath>
          </text>
        </svg>
      </div>

      {/* ---------- manifesto: ink fill ---------- */}
      <section className="manifesto" ref={manifesto} aria-label="What BBU is">
        <div className="pin">
          <span className="eyebrow">Mission brief</span>
          <p>
            {/* real text for assistive tech; the letter-by-letter ink fill below is visual only */}
            <span className="sr-only">{MANIFESTO}</span>
            {MANIFESTO.split(" ").map((word, wi) => (
              <Fragment key={wi}>
                <span className="wd" aria-hidden="true">{[...word].map((c, ci) => <span key={ci} className="ch">{c}</span>)}</span>{" "}
              </Fragment>
            ))}
            {STICKERS.map((s) => (
              <span key={s.text} className="sticker" data-pos={s.pos} style={{ ["--r" as string]: `${s.r}deg` }} aria-hidden="true">{s.text}</span>
            ))}
          </p>
        </div>
      </section>

      {/* ---------- latest entries: something real to read, straight after the brief ---------- */}
      {latest.length > 0 && (
        <section className="latest" aria-labelledby="latest-h">
          <div className="latest-head rv">
            <span className="eyebrow">Latest transmissions</span>
            <h2 id="latest-h">Read the log.</h2>
          </div>
          <ol className="latest-list">
            {latest.map((e, i) => (
              <li key={e.href} className="rv" style={{ ["--i" as string]: i }}>
                <a href={e.href}>
                  <span className="lt-m">{KIND_LABEL[e.kind] ?? e.kind} · {e.date} · {e.minutes} min read</span>
                  <span className="lt-t">{e.title}</span>
                  {e.summary && <span className="lt-s">{e.summary}</span>}
                  <span className="lt-a" aria-hidden="true">Read ↗</span>
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ---------- statement stack ---------- */}
      <section className="stack" ref={stack}>
        <div className="pin">
          <h2>
            <span className="sr-only">{STACK.join(" ")}</span>
            {STACK.map((w, i) => <span key={i} className={`w${i >= 4 ? " accent" : ""}`} aria-hidden="true"><span>{w}</span></span>)}
          </h2>
          <span className="tag-wip">Work in progress</span>
        </div>
      </section>

      {/* ---------- assembly: parts drift together and lock into place ---------- */}
      <Assembly />

      {/* ---------- trajectory through the disciplines ---------- */}
      <section className="traj" ref={traj} aria-labelledby="traj-h">
        <header className="traj-head rv">
          <span className="eyebrow">Flight plan</span>
          <h2 id="traj-h">Six disciplines,<br />one trajectory.</h2>
        </header>
        <svg ref={trajSvg} className="traj-svg" aria-hidden="true">
          <path ref={trajGhost} className="ghost" />
          <path ref={trajPath} className="live" />
        </svg>
        <div className="rider" ref={rider} aria-hidden="true"><Rider /></div>
        {DISCIPLINES.map((d, i) => (
          <div key={d.name} className="wp" ref={(el) => { wps.current[i] = el; }}>
            <i className="dot" aria-hidden="true" />
            <div className="wp-body">
              <span className="wp-n">Waypoint {String(i + 1).padStart(2, "0")}</span>
              <h3><GlyphIcon g={d.glyph} />{d.name}</h3>
              <p>{d.note}</p>
            </div>
          </div>
        ))}
      </section>

      {/* ---------- network: disciplines wired to the sections they feed ---------- */}
      <Network />

      {/* ---------- transmission log (FAQ) ---------- */}
      <section className="log" ref={faq} aria-labelledby="log-h">
        <div className="log-head rv">
          <span className="eyebrow">Transmission log</span>
          <h2 id="log-h">Things you<br />might ask.</h2>
        </div>
        <Log />
      </section>

      {/* ---------- sign-off ---------- */}
      <footer className="signoff">
        <div className="orbits" aria-hidden="true"><i /><i /><i /></div>
        <h2 className="eot rv" aria-label="End of transmission.">
          {"End of transmission.".split(" ").map((word, wi, all) => {
            const start = all.slice(0, wi).join(" ").length + (wi ? 1 : 0);
            return (
              <Fragment key={wi}>
                <span className="eot-w" aria-hidden="true">{[...word].map((c, ci) => <span key={ci} style={{ ["--i" as string]: start + ci }}>{c}</span>)}</span>{" "}
              </Fragment>
            );
          })}
        </h2>
        <div className="signoff-row">
          <button type="button" className="hello" data-magnetic onClick={onContact}>
            <span>Say hello</span><i aria-hidden="true">↗</i>
          </button>
          {SOCIALS.map((x) => <a key={x.label} className="lnk" href={x.href} target="_blank" rel="noreferrer">{x.label} ↗</a>)}
        </div>
        <FooterTools />
        <div className="signoff-meta">
          <span className="mark-row"><BbuMark /><span className="wordmark">Build Break Understand</span></span>
          <span>Built in public · Prototype {VERSION}</span>
        </div>
      </footer>
    </div>
  );
}

/** FAQ as a chat thread: pick a question, watch BBU type the answer. */
function Log() {
  const [thread, setThread] = useState<{ who: "you" | "bbu"; text: string }[]>([{ who: "you", text: FAQ[0].q }, { who: "bbu", text: FAQ[0].a }]);
  const [asked, setAsked] = useState<number[]>([0]);
  const [typing, setTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ask = (i: number) => {
    if (typing || asked.includes(i)) return;
    setAsked((a) => [...a, i]);
    setThread((t) => [...t, { who: "you", text: FAQ[i].q }]);
    setTyping(true);
    timer.current = setTimeout(() => { setTyping(false); setThread((t) => [...t, { who: "bbu", text: FAQ[i].a }]); }, S.reduced ? 0 : 900);
  };

  return (
    <div className="log-body">
      <ol className="thread" aria-live="polite">
        {thread.map((m, i) => (
          <li key={i} className={`msg ${m.who}`}>
            {m.who === "bbu" && <span className="av" aria-hidden="true"><BbuMark /></span>}
            <span className="bubble">{m.text}</span>
          </li>
        ))}
        {typing && <li className="msg bbu"><span className="av" aria-hidden="true"><BbuMark /></span><span className="bubble typing" aria-label="BBU is typing"><i /><i /><i /></span></li>}
      </ol>
      <div className="ask">
        <span className="ask-l">Ask</span>
        {FAQ.map((f, i) => (
          // aria-disabled, not disabled: a disabled button drops keyboard focus to <body> the moment it's asked
          <button key={f.q} type="button" className="q" aria-disabled={asked.includes(i) || typing} onClick={() => ask(i)}>{f.q}</button>
        ))}
      </div>
    </div>
  );
}
