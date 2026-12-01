"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import Lenis from "lenis";
import { useCallback, useEffect, useRef, useState } from "react";
import BbuMark from "@/components/BbuMark";
import Delta from "@/components/Delta";
import GLBoundary from "@/components/GLBoundary";
import ModuleMenu from "@/components/ModuleMenu";
import { INTRO_SKIP_T, INTRO_T } from "@/lib/intro";
import { createIntroAudio, setSoundPref, soundPref } from "@/lib/introAudio";
import { MODULES } from "@/lib/probe";
import { VERSION } from "@/lib/brand";
import { particleCount, tier } from "@/lib/perf";
import { CRAFT, readout } from "@/lib/traffic";
import { award } from "@/lib/eggs";
import { isBreaking, openOverlay } from "@/lib/overlay";
import { openChallenge } from "@/lib/challenge";
import { S } from "./state";
import After from "./After";
import Scene from "./scene/Scene";

/** Nav entries map to probe modules; choosing one flies to the exploded view and opens that module. */
const NAV = ["Projects", "Research", "Journal", "About"].map((section) => ({ section, index: MODULES.findIndex((m) => m.section === section) }));
const CONTACT = MODULES.findIndex((m) => m.section === "Contact");

/**
 * Pixel-ratio budget. Full DPR 2 on an integrated GPU (Iris Xe, 1440x900) ran the scene at ~23 fps,
 * so the stage renders at most 1.5x and a PerformanceMonitor walks it between 1x and the cap.
 */
const DPR_CAP = 1.5;
const dprFor = (factor: number) => {
  // lite tier (lib/perf): always 1x
  const cap = tier() === "lite" ? 1 : Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, DPR_CAP);
  return 1 + (cap - 1) * factor; // factor moves in steps of 0.5: 1x, halfway, cap
};

const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];

/** Letters for the hero line, each its own box so the opening shot can stagger them (read as one word via the heading's sr-only text). */
function Chars({ text, from = 0 }: { text: string; from?: number }) {
  return <>{[...text].map((ch, i) => <span key={i} className="ch" aria-hidden="true" style={{ ["--i" as string]: from + i }}>{ch}</span>)}</>;
}

/** One line of a split-text reveal. */
function Ln({ children, as: Tag = "span", className }: { children: React.ReactNode; as?: "span" | "small"; className?: string }) {
  return <span className={`ln${className ? ` ${className}` : ""}`}><Tag>{children}</Tag></span>;
}

/** A published entry the landing links to (read from /content at build time by app/page.tsx). */
export interface Teaser { href: string; kind: string; title: string; summary: string; /** already formatted */ date: string; minutes: number }

/** What's behind each door, said plainly in the module panel. */
function doorStatus(slug: string, counts: Record<string, number>) {
  if (!(slug in counts)) return null;
  const n = counts[slug];
  return n === 0 ? "Nothing published yet" : `${n} ${slug === "projects" ? (n === 1 ? "project" : "projects") : n === 1 ? "entry" : "entries"} published`;
}

export default function Landing({ latest = [], counts = {} }: { latest?: Teaser[]; counts?: Record<string, number> }) {
  const [panel, setPanel] = useState<number | null>(null);
  const [craft, setCraft] = useState<number | null>(null);
  const [intro, setIntro] = useState(false);
  const [sound, setSound] = useState(false);
  const [booted, setBooted] = useState(false);
  const [curtain, setCurtain] = useState(false);
  const bootRef = useRef<HTMLSpanElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const cursorLabel = useRef<HTMLSpanElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [loop, setLoop] = useState<"always" | "never">("always");
  const [warp, setWarp] = useState<{ x: number; y: number; i: number } | null>(null);
  // start at 1x; the monitor steps up (1.25x, then the 1.5x cap) only while frames hold ~60 fps
  const [dpr, setDpr] = useState(1);
  // post-processing: off on the lite tier, and switched off mid-visit if the frame rate can't hold (see PerformanceMonitor)
  const [fx, setFx] = useState(() => typeof window !== "undefined" && tier() === "full");
  const router = useRouter();
  const reg = useCallback((id: string) => (el: HTMLElement | null) => { S.dom[id] = el; }, []);

  /*
   * Panel focus: whatever opened the panel (a nav button or a module tag) is remembered, focus moves to
   * the panel's Enter link when it opens, and Escape or Close hand focus back to the opener.
   */
  const openerRef = useRef<HTMLElement | null>(null);
  const enterRef = useRef<HTMLAnchorElement>(null);
  const panelOpen = useRef(false);
  useEffect(() => {
    panelOpen.current = panel !== null;
    if (panel !== null) enterRef.current?.focus({ preventScroll: true });
  }, [panel]);
  const closePanel = useCallback(() => {
    if (!panelOpen.current) return;
    setPanel(null); S.hover = -1;
    const opener = openerRef.current; openerRef.current = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }, []);

  /** Scroll to the exploded view (95% of the probe track). Lenis plays the sequence fast on the way; reduced motion jumps. */
  const flyToOrbit = useCallback((duration: number) => {
    const max = (trackRef.current?.offsetHeight ?? document.documentElement.scrollHeight) - window.innerHeight;
    if (lenisRef.current) lenisRef.current.scrollTo(max * 0.95, { duration: S.reduced ? 0 : duration, immediate: S.reduced, force: true });
    else window.scrollTo({ top: max * 0.95, behavior: S.reduced ? "auto" : "smooth" });
  }, []);

  /** Fly to the exploded view and open a module once it is on screen. */
  const goToModule = useCallback((index: number) => {
    openerRef.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    // already parked on the exploded view: no scroll event will come, so open the panel now
    if (Math.abs(S.progTarget - 0.95) < 0.02 && !document.body.classList.contains("past")) { setPanel(index); S.hover = index; return; }
    S.pendingModule = index;
    flyToOrbit(2.4);
  }, [flyToOrbit]);

  /** "Enter the lab": straight to the exploded view, where every module is a door. Skips the opening shot if it's still playing. */
  const enterLab = useCallback(() => {
    if (S.introOn) S.finishIntro();
    flyToOrbit(1.6);
  }, [flyToOrbit]);

  /**
   * Leave for a module's page: the camera pushes into that part, a signal-blue circle blooms from its
   * anchor, and the page then grows out of the same point (FlyIn on the lab side reads the position).
   */
  const enterModule = useCallback((i: number) => {
    const dot = S.labels[i]?.dot;
    const x = dot ? Number(dot.getAttribute("cx")) || window.innerWidth / 2 : window.innerWidth / 2;
    const y = dot ? Number(dot.getAttribute("cy")) || window.innerHeight / 2 : window.innerHeight / 2;
    try { sessionStorage.setItem("bbu:fly", JSON.stringify({ x: Math.round(x), y: Math.round(y) })); } catch { /* storage blocked */ }
    S.flyIdx = i; S.fly = 0;
    setPanel(null);
    setWarp({ x, y, i });
    lenisRef.current?.stop();
    setTimeout(() => router.push(`/${MODULES[i].slug}`), S.reduced ? 0 : 1250);
  }, [router]);

  useEffect(() => { if (panel !== null) router.prefetch(`/${MODULES[panel].slug}`); }, [panel, router]);

  // coming back with "Return to orbit" (/?at=orbit): skip the preloader, land on the exploded view.
  // A blueprint link to one part (/?part=journal) lands there too, and opens that part's panel once the curtain is up.
  const atOrbit = useRef(false);
  const linkedPart = useRef(-1);
  useEffect(() => {
    S.flyIdx = -1; S.fly = 0; S.hover = -1; S.pendingModule = -1;
    const q = new URLSearchParams(window.location.search);
    const part = MODULES.findIndex((m) => m.slug === q.get("part"));
    if (q.get("at") !== "orbit" && part < 0) return;
    atOrbit.current = true;
    linkedPart.current = part;
    window.history.replaceState(null, "", "/");
    const max = (trackRef.current?.offsetHeight ?? document.documentElement.scrollHeight) - window.innerHeight;
    window.scrollTo(0, max * 0.95);
    lenisRef.current?.scrollTo(max * 0.95, { immediate: true });
    S.progTarget = S.prog = 0.95;
  }, []);
  useEffect(() => {
    if (!booted || linkedPart.current < 0) return;
    const i = linkedPart.current;
    linkedPart.current = -1;
    setPanel(i); S.hover = i;
  }, [booted]);

  /** The open part's own address, for the panel's "Copy link". */
  const [linkCopied, setLinkCopied] = useState(false);
  useEffect(() => setLinkCopied(false), [panel]);
  const copyPartLink = useCallback(async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?part=${slug}`);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2200);
    } catch { /* clipboard blocked: the address is still /?part=<slug> */ }
  }, []);

  // smooth scroll (Lenis), pointer input, keyboard
  useEffect(() => {
    S.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lenis: Lenis | null = null, raf = 0;
    if (!S.reduced) {
      lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
      lenisRef.current = lenis;
      lenis.on("scroll", (l: Lenis) => { S.scrollV = l.velocity; });
      const loop = (t: number) => { lenis?.raf(t); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    }
    const readScroll = () => {
      // the probe sequence owns the scroll track; the content below scrolls over it
      const trackH = trackRef.current?.offsetHeight ?? document.documentElement.scrollHeight;
      const max = trackH - window.innerHeight;
      S.progTarget = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      // the opening shot only advances while the stage renders: if the page got scrolled away from the top during
      // it (scrollbar, End key, a jump link), end it now instead of leaving the letterbox stuck on screen
      if (S.introOn && window.scrollY > window.innerHeight * 0.5) S.finishIntro();
      // stop rendering WebGL once the content fully covers the stage
      setLoop(window.scrollY > trackH + window.innerHeight * 0.1 ? "never" : "always");
      // open once the scroll has arrived at the exploded view (goToModule targets 0.95). A bare "> 0.9" also fired on
      // the first scroll event when coming up from the content below (progress reads 1 there), while the panel was
      // still hidden by body.past, so it opened early and focus could not move into it.
      if (S.sel >= 0 && S.progTarget > 0.01) S.select(-1);
      if (S.pendingModule >= 0 && Math.abs(S.progTarget - 0.95) < 0.02) { setPanel(S.pendingModule); S.hover = S.pendingModule; S.pendingModule = -1; }
    };
    const move = (e: PointerEvent) => {
      S.mouse.nx = (e.clientX / window.innerWidth) * 2 - 1;
      S.mouse.ny = -(e.clientY / window.innerHeight) * 2 + 1;
      S.mouse.inside = true;
      S.pointer.x = e.clientX; S.pointer.y = e.clientY;
      if (S.drag.on) {
        const dx = e.clientX - S.drag.x, dy = e.clientY - S.drag.y;
        S.drag.x = e.clientX; S.drag.y = e.clientY;
        S.drag.vy = dx * 0.006;
        if (Math.abs(S.drag.vy) > 0.32) S.egg("spin");
        S.spin.y += dx * 0.006;
        S.drag.rx = Math.max(-0.9, Math.min(0.9, S.drag.rx + dy * 0.004));
      }
    };
    const down = (e: PointerEvent) => {
      if (S.past || S.introOn || isBreaking() || (e.target as HTMLElement).closest("button, a, aside, nav, .after, .craft, .kon, .patch")) return;
      move(e);
      if (S.phase === 2) S.strike = true;
      else if (S.prog < 0.05) { S.drag.on = true; S.drag.x = e.clientX; S.drag.y = e.clientY; }
    };
    const up = () => { S.drag.on = false; };
    const leave = () => { S.mouse.inside = false; };
    let kon = 0;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { closePanel(); S.select(-1); }
      kon = e.key === KONAMI[kon] || e.key.toLowerCase() === KONAMI[kon] ? kon + 1 : e.key === KONAMI[0] ? 1 : 0;
      if (kon === KONAMI.length) { kon = 0; const on = document.body.classList.toggle("blueprint"); if (on) S.egg("blueprint"); }
    };
    readScroll();
    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    document.addEventListener("pointerleave", leave);
    document.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf); lenis?.destroy(); lenisRef.current = null;
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.removeEventListener("pointerleave", leave);
      document.removeEventListener("keydown", key);
    };
  }, [closePanel]);

  // context cursor + magnetic controls (fine pointers only)
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    document.body.classList.add("has-cursor");
    let raf = 0, cx = -100, cy = -100, size = 10;
    const tick = () => {
      const el = cursorRef.current, lbl = cursorLabel.current;
      const t = document.elementFromPoint(S.pointer.x, S.pointer.y) as HTMLElement | null;
      const overControl = !!t?.closest("button, a");
      const hint = overControl ? "Open" : S.drag.on ? "Drag" : S.cursorHint;
      cx += (S.pointer.x - cx) * (S.reduced ? 1 : 0.22);
      cy += (S.pointer.y - cy) * (S.reduced ? 1 : 0.22);
      const target = hint === "Strike" ? 46 : hint ? 64 : 10;
      size += (target - size) * (S.reduced ? 1 : 0.18);
      if (el) {
        el.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
        el.style.setProperty("--s", `${size}px`);
        el.dataset.mode = hint ? hint.toLowerCase() : "dot";
        el.classList.toggle("pressed", S.drag.on);
      }
      if (lbl && lbl.textContent !== hint) lbl.textContent = hint;
      // magnetic pull on marked controls (not under reduced motion)
      // (left alone while a page is broken: break mode owns every transform then)
      if (!S.reduced && !isBreaking()) document.querySelectorAll<HTMLElement>("[data-magnetic]").forEach((m) => {
        const r = m.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2;
        const dx = S.pointer.x - mx, dy = S.pointer.y - my, d = Math.hypot(dx, dy), reach = Math.max(r.width, r.height) * 0.9;
        const k = d < reach ? (1 - d / reach) * 0.35 : 0;
        m.style.transform = k ? `translate3d(${dx * k}px, ${dy * k}px, 0)` : "";
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); document.body.classList.remove("has-cursor"); };
  }, []);

  /*
   * Opening shot. Plays on every visit, after the preloader, unless motion is reduced or the visitor is
   * coming back to the orbit view. Any scroll, click or key (or the Skip button) fast-forwards it.
   * It builds the hero line word by word (see Director), so the hero only gets its normal reveal at the end.
   */
  const startIntro = useCallback(() => {
    if (S.reduced || atOrbit.current) return;
    S.intro = 0; S.introRate = 1 / INTRO_T; S.introOn = true; S.introBeat = 0; S.introPunch = -1;
    const c0 = S.dom.c0;
    if (c0) { c0.classList.remove("in"); c0.dataset.beat = "0"; }
    if (soundPref()) { S.audio = createIntroAudio(); S.audio?.resume().catch(() => { /* waits for a gesture */ }); }
    window.scrollTo(0, 0);
    lenisRef.current?.stop();
    document.body.classList.add("intro");
    setIntro(true);
  }, []);
  useEffect(() => { setSound(soundPref()); }, []);
  const toggleSound = () => {
    // sound was left on but the browser held the context until a gesture: this click is that gesture
    if (sound && S.audio && !S.audio.running) { void S.audio.resume(); return; }
    const next = !sound;
    setSound(next); setSoundPref(next);
    if (next && S.introOn && !S.audio) { S.audio = createIntroAudio(); void S.audio?.resume(); }
    if (!next) { S.audio?.stop(); S.audio = null; }
  };
  useEffect(() => {
    const endAudio = () => { S.audio?.stop(); S.audio = null; };
    S.introEnd = () => {
      document.body.classList.remove("intro");
      const c0 = S.dom.c0;
      if (c0) { delete c0.dataset.beat; c0.classList.add("in"); }
      endAudio();
      lenisRef.current?.start();
      setIntro(false);
    };
    S.finishIntro = () => { if (!S.introOn) return; S.intro = 1; S.introOn = false; S.introEnd?.(); };
    const skip = (e: Event) => {
      if (!S.introOn) return;
      if (e instanceof KeyboardEvent && (e.key === "Tab" || e.key === "Shift")) return;
      // the intro's own controls (Sound, Skip) do their own thing
      if (e.target instanceof Element && e.target.closest("#intro button")) return;
      S.introRate = Math.max(S.introRate, (1 - S.intro) / INTRO_SKIP_T);
    };
    const opts = { passive: true } as const;
    window.addEventListener("wheel", skip, opts);
    window.addEventListener("touchstart", skip, opts);
    window.addEventListener("pointerdown", skip, opts);
    window.addEventListener("keydown", skip);
    return () => {
      S.introEnd = null; S.introOn = false;
      endAudio();
      document.body.classList.remove("intro");
      window.removeEventListener("wheel", skip);
      window.removeEventListener("touchstart", skip);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, []);

  // crafts around the planet open a readout card; easter eggs report through a toast
  useEffect(() => {
    S.select = (i: number) => {
      if (i >= 0) S.focusIdx = i;
      S.sel = i;
      setCraft(i >= 0 ? i : null);
    };
    // eggs are shared site-wide (lib/eggs); the toast lives in the root overlay
    S.egg = award;
    return () => { S.select = (i: number) => { S.sel = i; }; S.egg = () => {}; };
  }, []);

  // the console and break mode reach into the landing: fly to a module or the orbit view, and hold the scroll while they're open
  useEffect(() => {
    const locks = new Set<string>();
    const goto = (e: Event) => { const i = (e as CustomEvent<number>).detail; if (typeof i === "number" && MODULES[i]) goToModule(i); };
    const orbit = () => enterLab();
    const lock = (e: Event) => {
      const d = (e as CustomEvent<{ who: string; on: boolean }>).detail;
      if (!d) return;
      if (d.on) locks.add(d.who); else locks.delete(d.who);
      if (locks.size) lenisRef.current?.stop(); else if (!S.introOn) lenisRef.current?.start();
    };
    window.addEventListener("bbu:goto", goto);
    window.addEventListener("bbu:orbit", orbit);
    window.addEventListener("bbu:lock", lock);
    return () => { window.removeEventListener("bbu:goto", goto); window.removeEventListener("bbu:orbit", orbit); window.removeEventListener("bbu:lock", lock); };
  }, [goToModule, enterLab]);

  // preloader: draw the mark, count the particle field, then lift the curtain
  useEffect(() => {
    const t0 = performance.now(), dur = S.reduced || atOrbit.current ? 0 : 1600;
    const total = particleCount(tier(), Math.min(window.innerWidth, window.innerHeight) < 700);
    // (the Canvas fallback sits inside the <canvas> element, so probe for WebGL directly)
    const noGL = (() => {
      try {
        const c = document.createElement("canvas"), g = c.getContext("webgl2") ?? c.getContext("webgl");
        g?.getExtension("WEBGL_lose_context")?.loseContext(); // release the probe context straight away
        return !g;
      } catch { return true; }
    })();
    let raf = 0, done: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const t = Math.min(1, (performance.now() - t0) / Math.max(1, dur));
      if (bootRef.current) bootRef.current.textContent = Math.round(total * (1 - Math.pow(1 - t, 3))).toLocaleString("en-US");
      // hold the curtain until the GPU warm-up has run (see Scene), so the opening shot starts without a hitch:
      // shader compiles on an integrated GPU (ANGLE on D3D11) can take seconds on a first visit. At most 10 s
      // after the scene mounts, not at all without WebGL, and never past 30 s.
      const now = performance.now();
      const ready = S.warm || noGL || (S.sceneAt > 0 && now - S.sceneAt > 10000) || now - t0 > 30000;
      if (t < 1 || !ready) raf = requestAnimationFrame(tick);
      else { startIntro(); setCurtain(true); done = setTimeout(() => { setBooted(true); S.booted = true; if (!S.introOn) S.dom.c0?.classList.add("in"); }, S.reduced || atOrbit.current ? 0 : 900); }
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); if (done) clearTimeout(done); };
  }, [startIntro]);

  const mod = panel === null ? null : MODULES[panel];
  const cr = craft === null ? null : CRAFT[craft];

  return (
    <>
      <div className="track" ref={trackRef} aria-hidden="true" />
      <nav className="pillnav" aria-label="Sections">
        {/* the newest real entry is one click from the top of the page */}
        {latest[0] ? (
          <a className="chip" href={latest[0].href} title={latest[0].title}><i className="pulse" aria-hidden="true" /><span className="chip-t">Latest log: {latest[0].title}</span></a>
        ) : (
          <span className="chip"><i className="pulse" aria-hidden="true" />Currently building: this site</span>
        )}
        <ul>
          {NAV.map((n) => (
            <li key={n.section}><button type="button" data-magnetic onClick={() => goToModule(n.index)}>{n.section}</button></li>
          ))}
        </ul>
        <ModuleMenu items={MODULES.map((m, i) => ({ key: m.slug, part: m.part, label: m.section, upcoming: m.upcoming, onSelect: () => goToModule(i) }))} />
        <button type="button" className="kon-btn" aria-label="Open console" title="Console ( / )" onClick={() => openOverlay("console")}>&gt;_</button>
        <button type="button" className="cta" data-magnetic onClick={() => goToModule(CONTACT)}>Say hello</button>
      </nav>

      <main>
      <GLBoundary fallback={<div id="nogl">This site needs WebGL, which this browser has turned off. <a href="/?read=1">Read it as drawings instead</a>.</div>}>
      <Canvas
        className="stage"
        dpr={dpr}
        frameloop={loop}
        gl={{ antialias: false, powerPreference: "high-performance" }}
        camera={{ fov: 38, near: 0.1, far: 3000, position: [0, 0, 200] }}
        onCreated={({ gl }) => gl.setClearColor(0x111315, 1)}
        onPointerMissed={(e) => { if (S.sel >= 0 && e.type === "click") S.select(-1); }}
        fallback={<div id="nogl">This site needs WebGL, which this browser has turned off. <a href="/?read=1">Read it as drawings instead</a>.</div>}
        role="img"
        aria-label="A stylised planet you can spin with a probe in orbit. Scrolling dives in to a probe made of particles that is built, shattered by a debris strike and opened into a labelled diagram."
      >
        <PerformanceMonitor
          factor={0} step={0.5} ms={200} iterations={8} flipflops={4}
          bounds={(hz) => (hz > 100 ? [70, 100] : [50, 58])}
          onChange={({ factor }) => setDpr(dprFor(factor))}
          onFallback={() => { setDpr(1); setFx(false); }}
        >
          <Scene fx={fx} />
        </PerformanceMonitor>
      </Canvas>
      </GLBoundary>

      <div className="hud" aria-hidden="true">
        <div className="tl"><span className="mark-row"><BbuMark /><span className="wordmark">Build Break Understand</span></span></div>
        <div className="tr">
          <span>Sim t <span className="num" ref={reg("t")}>0.00</span>s</span>
          <span className="hide-sm"><span className="num" ref={reg("n")}>0</span> particles · <span className="num" ref={reg("s")}>0</span> shards</span>
          <span>Uplink <span className="num" ref={reg("link")}>—</span></span>
          <span><span className="num" ref={reg("fps")}>0</span> fps</span>
        </div>
        <div className="bl">
          <div className="acts">
            {["01 Build", "02 Break", "03 Understand"].map((label, i) => (
              <div className="act" key={label} ref={reg(`act${i}`)}><span>{label}</span><div className="bar"><i ref={reg(`bar${i}`)} /></div></div>
            ))}
          </div>
        </div>
        <div className="br"><span ref={reg("hint")}>Drag the planet · scroll to dive in</span><span>Prototype {VERSION}</span></div>
      </div>

      <section className="copy" id="c0" ref={reg("c0")}>
        <span className="eyebrow"><Ln>An independent engineering journey</Ln></span>
        <h1>
          <Ln><Chars text="Build." /></Ln>
          <Ln><Chars text="Break." /></Ln>
          <Ln><Chars text="Understand" /><em className="ch" aria-hidden="true" style={{ ["--i" as string]: 10 }}>.</em></Ln>
          <span className="sr-only">Build. Break. Understand.</span>
        </h1>
        <div className="c0-cta">
          <button type="button" className="enterlab" data-magnetic onClick={enterLab}>Enter the lab <i aria-hidden="true">→</i></button>
          <span>or scroll for the story</span>
        </div>
      </section>
      <section className="copy actcopy" id="c1" ref={reg("c1")} style={{ opacity: 0 }}>
        <span className="eyebrow"><Ln>Act 01</Ln></span>
        <h2><Ln>Build</Ln><Ln as="small">things worth understanding.</Ln></h2>
        <p><Ln>Every particle has a home. The probe assembles module by module: bus, propulsion, instruments, power, and finally the antenna.</Ln></p>
        <span className="hint"><Ln>Assembly <span className="num" ref={reg("asm")}>0</span>%</Ln></span>
      </section>
      <section className="copy actcopy" id="c2" ref={reg("c2")} style={{ opacity: 0 }}>
        <span className="eyebrow"><Ln>Act 02</Ln></span>
        <h2><Ln>Break</Ln><Ln as="small">things worth questioning.</Ln></h2>
        <p><Ln>Scenario: a piece of orbital debris strikes the starboard wing. The probe is now a few hundred fragments, each on its own trajectory. Swipe to push them. Click to strike again.</Ln></p>
        <span className="hint"><Ln><span className="num" ref={reg("mov")}>0</span> shards in motion · peak <span className="num" ref={reg("v")}>0.0</span> u/s</Ln></span>
      </section>
      <section className="copy actcopy" id="c3" ref={reg("c3")} style={{ opacity: 0 }}>
        <span className="eyebrow"><Ln>Act 03</Ln></span>
        <h2><Ln>Understand</Ln><Ln as="small">things worth sharing.</Ln></h2>
        <p><Ln>The fragments return as an exploded view. Each module is a door into the lab.</Ln></p>
      </section>

      <div id="labels" ref={reg("labels")} style={{ opacity: 0 }}>
        <svg>
          {MODULES.map((m, i) => (
            <g key={m.part}>
              <line ref={(el) => { S.labels[i] = { ...(S.labels[i] ?? { el: null, dot: null }), line: el }; }} />
              <circle r="3.5" ref={(el) => { S.labels[i] = { ...(S.labels[i] ?? { el: null, line: null }), dot: el }; }} />
            </g>
          ))}
        </svg>
        {MODULES.map((m, i) => (
          <button
            key={m.part}
            type="button"
            className="tag"
            tabIndex={-1}
            ref={(el) => { S.labels[i] = { ...(S.labels[i] ?? { line: null, dot: null }), el }; }}
            onMouseEnter={() => { S.hover = i; }}
            onFocus={() => { S.hover = i; }}
            onMouseLeave={() => { if (S.hover === i && panel !== i) S.hover = -1; }}
            onBlur={() => { if (S.hover === i && panel !== i) S.hover = -1; }}
            onClick={(e) => { openerRef.current = e.currentTarget; setPanel(i); }}
          >
            <span className="pn">{m.part.split(" · ")[0]}<span className="pd"> · {m.part.split(" · ")[1]}</span></span>
            <span className="sn">{m.section}{m.upcoming && <span className="up">Upcoming</span>}</span>
          </button>
        ))}
      </div>

      <aside id="panel" hidden={!mod} aria-live="polite" aria-labelledby={mod ? "panel-h" : undefined}>
        {mod && (
          <>
            <span className="pn">{mod.part}{mod.upcoming ? " · Upcoming" : ""}</span>
            <h3 id="panel-h">{mod.section}</h3>
            <p>{mod.description}</p>
            {doorStatus(mod.slug, counts) && <span className="door">{doorStatus(mod.slug, counts)}</span>}
            <div className="panel-row">
              <a ref={enterRef} className="enter" href={`/${mod.slug}`} data-magnetic onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); enterModule(panel!); }}>Enter {mod.section} <i aria-hidden="true">→</i></a>
              <button type="button" onClick={closePanel}>Close</button>
            </div>
            <div className="panel-ref">
              <button type="button" onClick={() => copyPartLink(mod.slug)} aria-live="polite">{linkCopied ? "Link copied" : "Copy link"}</button>
              <button type="button" onClick={() => openChallenge({ title: `${mod.part}: ${mod.section}`, url: `/?part=${mod.slug}`, quote: mod.description })}>
                <Delta />Challenge
              </button>
            </div>
          </>
        )}
      </aside>

      {/* keyboard route to the crafts: hidden until focused */}
      <ul className="craftkeys" aria-label="Craft around the planet">
        {CRAFT.map((c, i) => (
          <li key={c.name}><button type="button" onClick={() => { if (S.prog < 0.03) S.select(i); }}>Inspect {c.name}</button></li>
        ))}
      </ul>
      <svg className="craftlead" aria-hidden="true" style={{ opacity: cr ? 1 : 0 }}>
        <line ref={reg("craftLine") as unknown as React.Ref<SVGLineElement>} />
        <circle r="4" ref={reg("craftDot") as unknown as React.Ref<SVGCircleElement>} />
      </svg>
      <aside className="craft" ref={reg("craft")} hidden={!cr} aria-live="polite" aria-labelledby={cr ? "craft-h" : undefined}>
        {cr && (
          <>
            <span className="pn">{cr.kind}</span>
            <h3 id="craft-h">{cr.name}</h3>
            <dl>
              {readout(cr).map(([k, val]) => (<div key={k}><dt>{k}</dt><dd>{val}</dd></div>))}
            </dl>
            <p>{cr.blurb}</p>
            <div className="craft-row">
              <span className="note">{cr.model === "plane" ? "Shown far above true height" : "Scene scaled to Earth"}</span>
              <button type="button" onClick={() => S.select(-1)}>Close</button>
            </div>
          </>
        )}
      </aside>

      <After onContact={() => goToModule(CONTACT)} latest={latest} />
      </main>

      {warp && (
        <div className="warp" style={{ ["--wx" as string]: `${warp.x}px`, ["--wy" as string]: `${warp.y}px` }} aria-hidden="true">
          <span className="warp-t"><small>{MODULES[warp.i].part}</small>{MODULES[warp.i].section}</span>
        </div>
      )}

      <div id="intro" ref={reg("intro")} aria-hidden={!intro} hidden={!intro}>
        <div className="fog" ref={reg("fog")} />
        <div className="lb top">
          <span className="tele" aria-hidden="true">
            <span className="num" ref={reg("tclock")}>T+00:00.00</span>
            <span>Alt <span className="num" ref={reg("talt")}>0</span> km</span>
          </span>
        </div>
        <div className="lb bottom">
          <span className="caps">
            <span ref={reg("ic0")}>Ground station · local dawn</span>
            <span ref={reg("ic1")}>Ascent · through the cloud layer</span>
            <span ref={reg("ic2")}>Orbit · a probe waiting to be built</span>
          </span>
          <button type="button" className="skip snd" aria-label="Sound" aria-pressed={sound} onClick={toggleSound}>Sound {sound ? "on" : "off"}</button>
          {/* ends the shot on the spot (it used to fast-forward for a second, which read as "nothing happened") */}
          <button type="button" className="skip" onClick={() => S.finishIntro()}>Skip intro</button>
        </div>
      </div>

      <div className="cursor" ref={cursorRef} aria-hidden="true"><span ref={cursorLabel} /></div>

      <div id="boot" className={`${curtain ? "lift" : ""} ${booted ? "gone" : ""}`} aria-hidden="true">
        <BbuMark className="logo" />
        <div className="meta"><span>Assembling particle field</span><span className="big" ref={bootRef}>0</span></div>
      </div>
    </>
  );
}
