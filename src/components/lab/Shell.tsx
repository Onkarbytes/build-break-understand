"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import BbuMark from "@/components/BbuMark";
import Delta from "@/components/Delta";
import ModuleMenu from "@/components/ModuleMenu";
import { MODULES } from "@/lib/probe";
import { openChallenge } from "@/lib/challenge";
import { isBreaking, openOverlay } from "@/lib/overlay";
import { isReading, setReading } from "@/lib/reading";

const LINKS = [
  { href: "/projects", label: "Projects" },
  { href: "/research", label: "Research" },
  { href: "/journal", label: "Journal" },
  { href: "/about", label: "About" },
];

/** Whether reading mode is on in this browser (false on the server and the first client render). */
export function useReadingMode() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(isReading());
    sync();
    window.addEventListener("bbu:read", sync);
    return () => window.removeEventListener("bbu:read", sync);
  }, []);
  return on;
}

/** Reading mode on or off. The two homes are different pages (/ and /read), so on either one it also moves you. */
export function ReadToggle({ className = "tool-btn" }: { className?: string }) {
  const on = useReadingMode();
  const router = useRouter();
  const path = usePathname();
  return (
    <button type="button" className={className} aria-pressed={on} onClick={() => {
      setReading(!on);
      // the two homes are different pages: switch between them
      if (path === "/" && !on) router.push("/read");
      else if (path === "/read" && on) router.push("/");
    }}>
      <i className="read-dot" aria-hidden="true" />Reading mode{on ? ": on" : ""}
    </button>
  );
}

/** Top bar on every module page: monogram, section links, "Return to orbit" and contact. */
export function LabNav() {
  const path = usePathname();
  const reading = useReadingMode();
  return (
    <header className="labnav">
      <Link href="/" className="labnav-mark" aria-label="Build Break Understand home"><BbuMark /><span className="wordmark">Build Break Understand</span></Link>
      <nav className="pillnav in-lab" aria-label="Sections">
        <Link href={reading ? "/" : "/?at=orbit"} className="orbit" data-magnetic><span aria-hidden="true">←</span> {reading ? "Index" : "Orbit"}</Link>
        <ul>
          {LINKS.map((l) => (
            <li key={l.href}><Link href={l.href} aria-current={path.startsWith(l.href) ? "page" : undefined} data-magnetic>{l.label}</Link></li>
          ))}
        </ul>
        <ModuleMenu items={MODULES.map((m) => ({ key: m.slug, part: m.part, label: m.section, upcoming: m.upcoming, href: `/${m.slug}`, current: path.startsWith(`/${m.slug}`) }))} />
        <button type="button" className="kon-btn" aria-label="Open console" title="Console ( / )" onClick={() => openOverlay("console")}>&gt;_</button>
        <Link href="/contact" className="cta" data-magnetic aria-current={path.startsWith("/contact") ? "page" : undefined}>Say hello</Link>
      </nav>
    </header>
  );
}

/** Set while FlyIn is mounted, i.e. once the visitor is already inside the lab. */
let labMounted = false;
/** How the last click moved between modules: "next"/"prev" for the header arrows, "" for anything else. */
let navDir = "";

/**
 * For the lab template: null on the first page of a visit (FlyIn's wipe is its entrance),
 * otherwise the direction of the move that brought the visitor here.
 */
export function pageSwapDir(): string | null {
  if (!labMounted) return null;
  const d = navDir; navDir = "";
  return d;
}

/**
 * Entry wipe. The page rises in from below with a CSS animation that starts on the first paint (see lab.css).
 * If the visitor arrived from the probe, it opens instead as a circle growing from the module they clicked
 * (position stored by the landing), swapped in before the first paint so the rise never shows.
 */
export function FlyIn({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    labMounted = true;
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLElement>("a[data-dir]") : null;
      navDir = a?.dataset.dir ?? "";
    };
    document.addEventListener("click", onClick, true);
    let from: { x: number; y: number } | null = null;
    try { const raw = sessionStorage.getItem("bbu:fly"); if (raw) { from = JSON.parse(raw); sessionStorage.removeItem("bbu:fly"); } } catch { /* storage blocked */ }
    let t: ReturnType<typeof setTimeout> | undefined;
    if (from) {
      el.style.setProperty("--ox", `${from.x}px`); el.style.setProperty("--oy", `${from.y}px`); el.classList.add("from-probe");
      document.documentElement.classList.add("fly-blue");
      t = setTimeout(() => document.documentElement.classList.remove("fly-blue"), 1400);
    }
    return () => {
      labMounted = false;
      document.removeEventListener("click", onClick, true);
      if (t) clearTimeout(t);
      document.documentElement.classList.remove("fly-blue");
    };
  }, []);
  return <div className="flyin" ref={ref}>{children}</div>;
}

/** Magnetic pull on [data-magnetic] controls, as on the landing (fine pointers only). */
export function Magnetic() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let px = -999, py = -999, raf = 0;
    const move = (e: PointerEvent) => { px = e.clientX; py = e.clientY; };
    const tick = () => {
      if (!isBreaking()) document.querySelectorAll<HTMLElement>("[data-magnetic]").forEach((m) => {
        const r = m.getBoundingClientRect(), dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy), reach = Math.max(r.width, r.height) * 0.9, k = d < reach ? (1 - d / reach) * 0.3 : 0;
        m.style.transform = k ? `translate3d(${dx * k}px, ${dy * k}px, 0)` : "";
      });
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); };
  }, []);
  return null;
}

/** Break this page, the mission patch and the console: the same three tools in every footer. */
export function FooterTools() {
  const at = (e: React.MouseEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  return (
    <div className="tools-row">
      <button type="button" className="tool-btn" onClick={(e) => openOverlay("break", at(e))}>Break this page</button>
      <button type="button" className="tool-btn" onClick={() => openOverlay("patch")}>Mission patch</button>
      <button type="button" className="tool-btn" onClick={() => openOverlay("console")}>Console <kbd>/</kbd></button>
      <button type="button" className="tool-btn" onClick={() => openChallenge({ title: document.title.replace(/\s*·\s*BBU\s*$/, ""), url: window.location.pathname })}>
        <Delta />Challenge this page
      </button>
      <ReadToggle />
    </div>
  );
}

/** Adds .in to [data-rv] elements as they scroll into view. */
export function Reveals() {
  const path = usePathname();
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.15 });
    document.querySelectorAll("[data-rv]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [path]);
  return null;
}
