"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { award } from "@/lib/eggs";

/*
 * Break this page. The site's thesis, applied to the site itself:
 *   Build       the page as it was rendered
 *   Break       an impact cracks the screen and every visible element (heading, paragraph, button, icon) becomes a
 *               rigid body with gravity, walls and box collisions. Drag to fling a part; click empty space to strike.
 *   Understand  the parts fly home and the page is drawn as an exploded blueprint: each part outlined and labelled
 *               with its element, typeface, size and colour token, plus a legend of what the page is made of.
 *   Rebuild     everything snaps back and every inline style is restored.
 * Elements are moved in place with transforms (never re-parented or cloned), so React's DOM is untouched.
 * Reduced motion skips the physics and goes straight to the blueprint.
 */

type Phase = "idle" | "broken" | "understand";

/** What counts as a "part". Only the outermost match is taken, so a list row breaks off as one piece. */
const SEL = [
  "h1", "h2", "h3", "h4", "p", "li", "a", "button", "img", "svg", "figure", "blockquote", "pre", "dt", "dd", "label", "input", "textarea",
  ".eyebrow", ".chip", ".sticker", ".act", ".mark-row", ".hud .tr > span", ".hud .br > span", ".tag-wip", ".lt-m", ".door", ".pn",
].join(",");
/** Never broken: the overlays themselves, hidden helpers, and anything holding a WebGL canvas. */
const EXCLUDE = ".kon, .bk-ui, .bk-fx, .bk-bp, .patch, #boot, #intro, .egg, .cursor, .sr-only, .skip-link, .craftkeys, .warp, .msheet, [aria-hidden='true'] .sr-only";
const MAX_ATOMS = 140;
/** Containers that clip their children; opened up while the page is broken so parts can fly out of them. */
const UNCLIP = ".signoff, .asm-pin, .net-pin, .ribbon, .stack .w, .ln, .lost, .chip-t";

interface Atom {
  el: HTMLElement;
  w: number; h: number;
  ox: number; oy: number;
  x: number; y: number;
  vx: number; vy: number;
  a: number; va: number;
  m: number;
  /** Thrown by the visitor (dragged and released), as opposed to flung by the impact. */
  thrown?: boolean;
  base: string;
  saved: { transform: string; transition: string; display: string; willChange: string; transformOrigin: string };
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** The site's colour tokens, read from :root, so labels say "bone" instead of rgb(233, 231, 224). */
function tokens() {
  const cs = getComputedStyle(document.documentElement);
  return ["bone", "obsidian", "graphite", "graphite-text", "signal", "signal-text", "signal-ink", "signal-hover", "on-signal"]
    .map((n) => ({ n, rgb: hexToRgb(cs.getPropertyValue(`--${n}`).trim()) }))
    .filter((t): t is { n: string; rgb: number[] } => !!t.rgb);
}
function hexToRgb(h: string) {
  let m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(h)?.[1];
  if (!m) return null;
  if (m.length === 3) m = [...m].map((c) => c + c).join(""); // browsers may report #FFFFFF as #fff
  const v = parseInt(m, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function colourName(css: string, toks: { n: string; rgb: number[] }[]) {
  const m = css.match(/[\d.]+/g);
  if (!m) return css;
  const [r, g, b, a = 1] = m.map(Number);
  let best = "", bd = 1e9;
  for (const t of toks) { const d = Math.hypot(r - t.rgb[0], g - t.rgb[1], b - t.rgb[2]); if (d < bd) { bd = d; best = t.n; } }
  const name = bd < 14 ? best : `#${[r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`;
  return a < 0.98 ? `${name} ${Math.round(a * 100)}%` : name;
}
function fontName(family: string) {
  if (/space.?grotesk/i.test(family)) return "Space Grotesk";
  if (/plex.?mono/i.test(family)) return "IBM Plex Mono";
  if (/inter/i.test(family)) return "Inter";
  return family.split(",")[0].replace(/["']/g, "").trim();
}

interface Label { x: number; y: number; w: number; h: number; lx: number; ly: number; text: string; big: boolean }
interface Legend { parts: number; fonts: [string, number][]; colours: [string, number][]; sizes: [number, number] }

function describe(el: HTMLElement, toks: { n: string; rgb: number[] }[]) {
  const tag = el.tagName.toLowerCase();
  const cls = typeof el.className === "string" ? el.className.split(/\s+/).find((c) => c && !/^(in|on|hot|lit|rv|ch)$/.test(c)) : "";
  const name = `${tag}${cls ? `.${cls}` : ""}`;
  const r = el.getBoundingClientRect();
  if (tag === "svg" || tag === "img" || tag === "figure") return { name, line: `${name} · ${Math.round(r.width)} × ${Math.round(r.height)}`, font: "", colour: "", size: 0 };
  // typography comes from whoever holds the first visible text (a list item's link, not the list item)
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent?.trim() && !n.parentElement?.closest(".sr-only") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
  const first = walk.nextNode();
  const hasText = !!first;
  const cs = getComputedStyle(first?.parentElement ?? el);
  if (!hasText) return { name, line: `${name} · ${Math.round(r.width)} × ${Math.round(r.height)}`, font: "", colour: "", size: 0 };
  const font = fontName(cs.fontFamily), size = parseFloat(cs.fontSize), colour = colourName(cs.color, toks);
  return { name, line: `${name} · ${font} ${cs.fontWeight} · ${Math.round(size)}px · ${colour}`, font, colour: colour.split(" ")[0], size };
}

export default function BreakMode() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [count, setCount] = useState(0);
  const [labels, setLabels] = useState<Label[]>([]);
  const [legend, setLegend] = useState<Legend | null>(null);
  const [cracks, setCracks] = useState<{ x: number; y: number; paths: string[]; key: number } | null>(null);
  const atoms = useRef<Atom[]>([]);
  const raf = useRef(0);
  const phaseRef = useRef<Phase>("idle");
  const opener = useRef<HTMLElement | null>(null);
  const firstBtn = useRef<HTMLButtonElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  phaseRef.current = phase;

  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  const write = (b: Atom) => {
    b.el.style.transform = `translate3d(${(b.x - b.ox).toFixed(2)}px, ${(b.y - b.oy).toFixed(2)}px, 0) rotate(${b.a.toFixed(4)}rad)${b.base}`;
  };

  /** Measure the page and turn every visible part into a body. */
  const collect = () => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const cand = [...document.querySelectorAll<HTMLElement>(SEL)].filter((el) => {
      if (el.closest(EXCLUDE) || el.querySelector("canvas")) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return false;
      if (r.width > vw * 0.95 && r.height > vh * 0.6) return false;
      const ck = (el as HTMLElement & { checkVisibility?: (o: object) => boolean }).checkVisibility;
      if (ck && !ck.call(el, { opacityProperty: true, visibilityProperty: true })) return false;
      return true;
    });
    const set = new Set(cand);
    let picked = cand.filter((el) => { for (let p = el.parentElement; p; p = p.parentElement) if (set.has(p)) return false; return true; });
    if (picked.length > MAX_ATOMS) {
      const area = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
      const keep = new Set([...picked].sort((a, b) => area(b) - area(a)).slice(0, MAX_ATOMS));
      picked = picked.filter((el) => keep.has(el));
    }
    return picked.map<Atom>((el) => {
      const saved = { transform: el.style.transform, transition: el.style.transition, display: el.style.display, willChange: el.style.willChange, transformOrigin: el.style.transformOrigin };
      const cs = getComputedStyle(el);
      if (cs.display === "inline") el.style.display = "inline-block"; // transforms don't apply to inline boxes
      el.style.transition = "none";
      const base = el.style.transform ? ` ${el.style.transform}` : cs.transform && cs.transform !== "none" ? ` ${cs.transform}` : "";
      // a block's box is often far wider than its text (a heading spans the column): collide with the ink, not the box,
      // and spin around the ink's centre
      const r = el.getBoundingClientRect();
      let t = r;
      if (!base && el.childNodes.length && !/^(svg|img|button|input|textarea)$/i.test(el.tagName)) {
        const range = document.createRange(); range.selectNodeContents(el);
        const q = range.getBoundingClientRect();
        if (q.width > 2 && q.height > 2 && q.width * q.height < r.width * r.height * 0.92) {
          t = q;
          el.style.transformOrigin = `${(q.left + q.width / 2 - r.left).toFixed(1)}px ${(q.top + q.height / 2 - r.top).toFixed(1)}px`;
        }
      }
      const ox = t.left + t.width / 2, oy = t.top + t.height / 2;
      return { el, w: t.width, h: t.height, ox, oy, x: ox, y: oy, vx: 0, vy: 0, a: 0, va: 0, m: Math.max(400, t.width * t.height), base, saved };
    });
  };

  /** Put every part back exactly as it was. */
  const restore = () => {
    for (const b of atoms.current) {
      b.el.style.transform = b.saved.transform;
      b.el.style.transition = b.saved.transition;
      b.el.style.display = b.saved.display;
      b.el.style.willChange = b.saved.willChange;
      b.el.style.transformOrigin = b.saved.transformOrigin;
    }
    atoms.current = [];
  };

  const lock = (on: boolean) => {
    document.documentElement.classList.toggle("breaking", on);
    window.dispatchEvent(new CustomEvent("bbu:lock", { detail: { who: "break", on } }));
  };

  /** Fly home, then draw the blueprint. */
  const understand = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const list = atoms.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.forEach((b, i) => {
      b.el.style.transition = reduced ? "none" : `transform .9s cubic-bezier(.2, .9, .25, 1) ${Math.min(i * 8, 400)}ms`;
      b.el.style.transform = b.saved.transform || (b.base ? b.base.trim() : "");
      b.x = b.ox; b.y = b.oy; b.a = 0; b.vx = b.vy = b.va = 0;
    });
    setPhase("understand");
    later(() => {
      const toks = tokens(), vw = window.innerWidth, vh = window.innerHeight;
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      const fonts = new Map<string, number>(), colours = new Map<string, number>();
      let lo = 1e9, hi = 0;
      const out: Label[] = [];
      const order = [...list].sort((a, b) => b.w * b.h - a.w * a.h);
      for (const b of order) {
        const r = b.el.getBoundingClientRect();
        const d = describe(b.el, toks);
        if (d.font) fonts.set(d.font, (fonts.get(d.font) ?? 0) + 1);
        if (d.colour) colours.set(d.colour, (colours.get(d.colour) ?? 0) + 1);
        if (d.size) { lo = Math.min(lo, d.size); hi = Math.max(hi, d.size); }
        const tw = Math.min(vw - 16, d.line.length * 6.6 + 14), th = 20;
        const spots = [[r.left, r.top - th - 3], [r.left, r.bottom + 3], [r.right - tw, r.top - th - 3], [r.right - tw, r.bottom + 3]];
        let spot: number[] | null = null;
        for (const [sx, sy] of spots) {
          const x = Math.max(8, Math.min(vw - tw - 8, sx)), y = sy;
          if (y < 8 || y + th > vh - 70) continue;
          if (placed.some((p) => x < p.x + p.w + 4 && x + tw + 4 > p.x && y < p.y + p.h + 2 && y + th + 2 > p.y)) continue;
          spot = [x, y]; break;
        }
        if (spot && out.length < 70) placed.push({ x: spot[0], y: spot[1], w: tw, h: th });
        out.push({ x: r.left, y: r.top, w: r.width, h: r.height, lx: spot ? spot[0] : -1, ly: spot ? spot[1] : -1, text: d.line, big: r.width * r.height > 40000 });
      }
      setLabels(out);
      setLegend({ parts: list.length, fonts: [...fonts].sort((a, b) => b[1] - a[1]), colours: [...colours].sort((a, b) => b[1] - a[1]).slice(0, 6), sizes: [lo === 1e9 ? 0 : lo, hi] });
    }, reduced ? 0 : 1100);
  }, []);

  /** Snap back and hand the page over again. */
  const rebuild = useCallback(() => {
    if (phaseRef.current === "idle") return;
    cancelAnimationFrame(raf.current);
    clearTimers();
    setLabels([]); setLegend(null); setCracks(null);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    atoms.current.forEach((b, i) => {
      b.el.style.transition = reduced ? "none" : `transform .7s cubic-bezier(.2, .9, .25, 1) ${Math.min(i * 5, 250)}ms`;
      b.el.style.transform = b.saved.transform || (b.base ? b.base.trim() : "");
    });
    setPhase("idle");
    later(() => {
      restore();
      lock(false);
      const o = opener.current; opener.current = null;
      if (o?.isConnected) o.focus({ preventScroll: true });
    }, reduced ? 0 : 1000);
  }, []);

  /** The physics. Box bodies with rotated AABB extents: gravity, floor, walls, pairwise separation and impulses. */
  const simulate = useCallback(() => {
    const G = 2400, REST = 0.28, SUB = 2;
    let last = performance.now();
    const ptr = { x: 0, y: 0, vx: 0, vy: 0, held: null as Atom | null, gx: 0, gy: 0, t: 0 };
    let escaped = false;

    const ext = (b: Atom) => {
      const c = Math.abs(Math.cos(b.a)), s = Math.abs(Math.sin(b.a));
      return [(b.w * c + b.h * s) / 2, (b.w * s + b.h * c) / 2];
    };
    const hit = (x: number, y: number) => {
      const list = atoms.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i], dx = x - b.x, dy = y - b.y, c = Math.cos(-b.a), s = Math.sin(-b.a);
        const lx = dx * c - dy * s, ly = dx * s + dy * c;
        if (Math.abs(lx) <= b.w / 2 + 6 && Math.abs(ly) <= b.h / 2 + 6) return b;
      }
      return null;
    };
    const strike = (x: number, y: number, power: number) => {
      for (const b of atoms.current) {
        const dx = b.x - x, dy = b.y - y, d = Math.max(30, Math.hypot(dx, dy));
        const k = power * Math.exp(-d / 320) * (300 / Math.sqrt(b.m) + 0.6);
        b.vx += (dx / d) * k; b.vy += (dy / d) * k - k * 0.35; b.va += rnd(-4, 4) * Math.min(1, k / 900);
      }
    };

    const down = (e: PointerEvent) => {
      if (phaseRef.current !== "broken" || (e.target as Element)?.closest?.(".bk-ui")) return;
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.vx = ptr.vy = 0; ptr.t = performance.now();
      const b = hit(e.clientX, e.clientY);
      if (b) { ptr.held = b; ptr.gx = b.x - e.clientX; ptr.gy = b.y - e.clientY; }
      else strike(e.clientX, e.clientY, 1300);
    };
    const move = (e: PointerEvent) => {
      const now = performance.now(), dt = Math.max(1, now - ptr.t) / 1000;
      const vx = (e.clientX - ptr.x) / dt, vy = (e.clientY - ptr.y) / dt;
      ptr.vx = ptr.vx * 0.6 + vx * 0.4; ptr.vy = ptr.vy * 0.6 + vy * 0.4;
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = now;
      // a fast swipe through the pile pushes what it touches
      if (!ptr.held && phaseRef.current === "broken" && Math.hypot(ptr.vx, ptr.vy) > 900) {
        for (const b of atoms.current) {
          const [ex, ey] = ext(b);
          if (Math.abs(b.x - ptr.x) < ex + 24 && Math.abs(b.y - ptr.y) < ey + 24) { b.vx += ptr.vx * 0.08; b.vy += ptr.vy * 0.08; b.va += (ptr.vx > 0 ? 1 : -1) * 0.6; }
        }
      }
    };
    const up = () => {
      const b = ptr.held; ptr.held = null;
      if (b) { b.vx = Math.max(-5200, Math.min(5200, ptr.vx)); b.vy = Math.max(-5200, Math.min(5200, ptr.vy)); b.va += ptr.vx * 0.002; b.thrown = true; }
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);

    // the floor is the top of the toolbar, so nothing lands out of sight behind it
    let floor = window.innerHeight;
    const measure = () => { const bar = document.querySelector(".bk-bar")?.getBoundingClientRect(); floor = bar && bar.height ? bar.top - 8 : window.innerHeight; };
    measure();
    window.addEventListener("resize", measure);
    const step = (dt: number) => {
      const list = atoms.current, W = window.innerWidth, H = floor;
      for (const b of list) {
        if (b === ptr.held) {
          const tx = ptr.x + ptr.gx, ty = ptr.y + ptr.gy;
          b.vx = (tx - b.x) / dt * 0.5; b.vy = (ty - b.y) / dt * 0.5;
          b.x += (tx - b.x) * 0.5; b.y += (ty - b.y) * 0.5; b.va *= 0.9; b.a += b.va * dt;
          continue;
        }
        b.vy += G * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
        b.va *= 0.995;
        const [ex, ey] = ext(b);
        if (b.y + ey > H) {
          b.y = H - ey;
          if (b.vy > 0) b.vy = -b.vy * REST;
          b.vx *= 0.9;
          // settle flat: wide parts lie on a long side, near-square ones on any side
          const q = b.w > b.h * 1.6 ? Math.PI : Math.PI / 2, target = Math.round(b.a / q) * q;
          b.va = b.va * 0.8 + (target - b.a) * 10 * dt * 6;
        }
        if (b.x - ex < 0) { b.x = ex; if (b.vx < 0) b.vx = -b.vx * 0.5; }
        if (b.x + ex > W) { b.x = W - ex; if (b.vx > 0) b.vx = -b.vx * 0.5; }
        if (!escaped && b.thrown && b.y + ey < -window.innerHeight * 0.5 && b.vy < 0) { escaped = true; award("escape"); }
      }
      // box against box: push apart along the shallower axis and trade momentum along it
      for (let i = 0; i < list.length; i++) {
        const A = list[i], [ax, ay] = ext(A);
        for (let j = i + 1; j < list.length; j++) {
          const B = list[j];
          const dx = B.x - A.x, dy = B.y - A.y;
          const [bx, by] = ext(B);
          const ox = ax + bx - Math.abs(dx); if (ox <= 0) continue;
          const oy = ay + by - Math.abs(dy); if (oy <= 0) continue;
          const ia = A === ptr.held ? 0 : 1 / A.m, ib = B === ptr.held ? 0 : 1 / B.m, sum = ia + ib;
          if (!sum) continue;
          if (ox < oy) {
            const n = dx < 0 ? -1 : 1, c = ox / sum;
            A.x -= n * c * ia; B.x += n * c * ib;
            const rel = (B.vx - A.vx) * n;
            if (rel < 0) { const jx = -(1 + 0.2) * rel / sum; A.vx -= n * jx * ia; B.vx += n * jx * ib; }
            A.vy *= 0.98; B.vy *= 0.98;
          } else {
            const n = dy < 0 ? -1 : 1, c = oy / sum;
            A.y -= n * c * ia; B.y += n * c * ib;
            const rel = (B.vy - A.vy) * n;
            if (rel < 0) { const jy = -(1 + 0.15) * rel / sum; A.vy -= n * jy * ia; B.vy += n * jy * ib; }
            // resting contact: friction, and the upper part settles flat
            A.vx *= 0.94; B.vx *= 0.94;
            const top = n > 0 ? A : B, q = top.w > top.h * 1.6 ? Math.PI : Math.PI / 2;
            top.va = top.va * 0.85 + (Math.round(top.a / q) * q - top.a) * 3;
          }
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(1 / 30, (now - last) / 1000); last = now;
      for (let s = 0; s < SUB; s++) step(dt / SUB);
      for (const b of atoms.current) write(b);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("resize", measure);
    };
  }, []);

  const stopSim = useRef<(() => void) | null>(null);

  /** Crack the screen at (x, y), shiver for a beat, then launch everything. */
  const start = useCallback((ix?: number, iy?: number) => {
    if (phaseRef.current !== "idle" || atoms.current.length) return;
    opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    (document.activeElement as HTMLElement | null)?.blur?.();
    lock(true);
    const list = collect();
    atoms.current = list;
    setCount(list.length);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { setPhase("broken"); understand(); return; }
    const x = ix ?? window.innerWidth / 2, y = iy ?? window.innerHeight * 0.45;
    // cracks: a dozen jagged branches from the impact point
    const paths: string[] = [];
    for (let k = 0; k < 13; k++) {
      let a = (k / 13) * Math.PI * 2 + rnd(-0.2, 0.2), px = x, py = y, d = `M ${x.toFixed(0)} ${y.toFixed(0)}`;
      const len = rnd(120, Math.max(window.innerWidth, window.innerHeight) * 0.7);
      for (let s = 0, n = 6 + Math.floor(rnd(0, 5)); s < n; s++) {
        a += rnd(-0.45, 0.45); const seg = len / n;
        px += Math.cos(a) * seg; py += Math.sin(a) * seg; d += ` L ${px.toFixed(0)} ${py.toFixed(0)}`;
      }
      paths.push(d);
    }
    setCracks({ x, y, paths, key: Date.now() });
    setPhase("broken");
    // shiver: parts tremble in place while the cracks run
    const t0 = performance.now();
    const shiver = (now: number) => {
      const t = (now - t0) / 1000;
      for (const b of list) { b.x = b.ox + rnd(-2, 2) * (1 - t * 2.5); b.y = b.oy + rnd(-2, 2) * (1 - t * 2.5); write(b); }
      if (t < 0.34) raf.current = requestAnimationFrame(shiver);
      else {
        for (const b of list) {
          b.x = b.ox; b.y = b.oy;
          const dx = b.x - x, dy = b.y - y, d = Math.max(40, Math.hypot(dx, dy));
          const sp = (1100 * Math.exp(-d / 700) + rnd(150, 450)) * (260 / Math.sqrt(b.m) + 0.55);
          b.vx = (dx / d) * sp + rnd(-120, 120); b.vy = (dy / d) * sp - rnd(350, 800); b.va = rnd(-5, 5) * (120 / Math.sqrt(b.m) + 0.3);
          b.el.style.willChange = "transform";
        }
        stopSim.current = simulate();
      }
    };
    raf.current = requestAnimationFrame(shiver);
    later(() => setCracks(null), 1500);
  }, [simulate, understand]);

  // open from anywhere (lib/overlay); Escape rebuilds
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ x: number; y: number } | undefined>).detail; start(d?.x, d?.y); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && phaseRef.current !== "idle") { e.preventDefault(); rebuild(); } };
    window.addEventListener("bbu:break", on);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("bbu:break", on); window.removeEventListener("keydown", key); };
  }, [start, rebuild]);

  // stop the physics listeners whenever we leave the broken phase; clean up completely on unmount (route change)
  useEffect(() => { if (phase !== "broken") { stopSim.current?.(); stopSim.current = null; } }, [phase]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); stopSim.current?.(); clearTimers(); restore(); document.documentElement.classList.remove("breaking"); }, []);
  useEffect(() => { if (phase !== "idle") firstBtn.current?.focus({ preventScroll: true }); }, [phase]);

  const unclip = phase !== "idle";
  useEffect(() => {
    if (!unclip) return;
    const els = [...document.querySelectorAll<HTMLElement>(UNCLIP)];
    const saved = els.map((el) => [el.style.overflow, el.style.clipPath]);
    els.forEach((el) => { el.style.overflow = "visible"; el.style.clipPath = "none"; });
    return () => els.forEach((el, i) => { el.style.overflow = saved[i][0]; el.style.clipPath = saved[i][1]; });
  }, [unclip]);

  return (
    <>
      {cracks && (
        <svg key={cracks.key} className="bk-fx" aria-hidden="true">
          <circle cx={cracks.x} cy={cracks.y} r="1" className="bk-flash" />
          {cracks.paths.map((d, i) => <path key={i} d={d} style={{ ["--i" as string]: i }} />)}
        </svg>
      )}
      {phase === "understand" && (
        <div className="bk-bp" aria-hidden="true">
          {labels.map((l, i) => (
            <div key={i}>
              <i className={`bk-box${l.big ? " big" : ""}`} style={{ left: l.x, top: l.y, width: l.w, height: l.h, ["--i" as string]: i }} />
              {l.lx >= 0 && <span className="bk-lab" style={{ left: l.lx, top: l.ly, ["--i" as string]: i }}>{l.text}</span>}
            </div>
          ))}
        </div>
      )}
      <div className="bk-ui" role="region" aria-label="Break mode" hidden={phase === "idle"}>
        {phase === "understand" && legend && (
          <div className="bk-legend">
            <span className="bk-eyebrow">Exploded view of this page</span>
            <dl>
              <div><dt>Parts</dt><dd>{legend.parts}</dd></div>
              <div><dt>Typefaces</dt><dd>{legend.fonts.map(([f, n]) => `${f} ×${n}`).join(" · ") || "none"}</dd></div>
              <div><dt>Colours</dt><dd className="bk-sw">{legend.colours.map(([c, n]) => <span key={c}><i style={{ background: /^#/.test(c) ? c : `var(--${c})` }} />{c} ×{n}</span>)}</dd></div>
              {legend.sizes[1] > 0 && <div><dt>Type sizes</dt><dd>{Math.round(legend.sizes[0])} to {Math.round(legend.sizes[1])} px</dd></div>}
            </dl>
          </div>
        )}
        <div className="bk-bar">
          <p className="bk-status" aria-live="polite">
            {phase === "broken" && <><b>Page broken.</b> {count} parts loose. Drag to throw one, click empty space to strike.</>}
            {phase === "understand" && <><b>Understood.</b> Every part labelled with what it&apos;s made of.</>}
          </p>
          {phase === "broken" && <button ref={firstBtn} type="button" className="bk-go" onClick={understand}>Understand</button>}
          <button ref={phase === "understand" ? firstBtn : undefined} type="button" className="bk-re" onClick={rebuild}>Rebuild <kbd>Esc</kbd></button>
        </div>
      </div>
    </>
  );
}
