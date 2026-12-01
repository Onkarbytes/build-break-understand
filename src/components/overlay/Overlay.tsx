"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { recordVisit } from "@/lib/visits";
import { EGG_TOTAL, type EggEvent } from "@/lib/eggs";
import { openOverlay } from "@/lib/overlay";
import { setReading } from "@/lib/reading";
import BreakMode from "./BreakMode";
import Challenge, { ChallengeSelect } from "./Challenge";
import Console from "./Console";
import Patch from "./Patch";
import "./overlay.css";
import "./challenge.css";

/**
 * Site-wide layer, mounted once in the root layout (not on Studio): the console, break mode, the mission patch,
 * the Challenge composer (and its button over selected words) and the easter-egg toast. Each opens from a window event (lib/overlay), so any page can trigger them.
 */
export default function Overlay() {
  const path = usePathname() ?? "/";
  const studio = path.startsWith("/admin");

  useEffect(() => { if (!studio) recordVisit(path); }, [path, studio]);

  // ?read=1 (or 0) on any address: switch reading mode in this browser, then drop it from the address
  useEffect(() => {
    const u = new URL(window.location.href), r = u.searchParams.get("read");
    // the reading home is reading mode: arriving there by any route turns it on
    if (u.pathname === "/read" && r !== "0" && !document.documentElement.classList.contains("reading")) { setReading(true); return; }
    if (r !== "1" && r !== "0") return;
    setReading(r === "1");
    u.searchParams.delete("read");
    window.history.replaceState(window.history.state, "", `${u.pathname}${u.search}${u.hash}`);
  }, []);

  // "/" or "`" opens the console from anywhere, unless the visitor is typing somewhere
  useEffect(() => {
    if (studio) return;
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "/" && e.key !== "`") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return;
      const root = document.documentElement;
      if (root.classList.contains("console-open") || root.classList.contains("breaking")) return;
      e.preventDefault();
      openOverlay("console");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [studio]);

  if (studio) return null;
  return (
    <>
      <Console />
      <BreakMode />
      <Patch />
      <Challenge />
      <ChallengeSelect />
      <EggToast />
    </>
  );
}

/** "Easter egg found · n of 6", on every page. */
function EggToast() {
  const [toast, setToast] = useState<(EggEvent & { key: number }) | null>(null);
  useEffect(() => {
    let hide: ReturnType<typeof setTimeout> | undefined;
    const on = (e: Event) => {
      const d = (e as CustomEvent<EggEvent>).detail;
      setToast({ ...d, key: Date.now() });
      if (hide) clearTimeout(hide);
      hide = setTimeout(() => setToast(null), 5600);
    };
    window.addEventListener("bbu:egg", on);
    // the console greeting, now on every page
    console.log(
      "%cBuild. Break. Understand.%c\nYou opened the devtools console, so you're the kind of person this site is for.\nThere are %d easter eggs on this site. None of them are in here. Press / for a better console.",
      "font: 700 18px 'Space Grotesk', sans-serif; color: #1F6BFF", "font: 12px 'IBM Plex Mono', monospace; color: inherit", EGG_TOTAL,
    );
    return () => { window.removeEventListener("bbu:egg", on); if (hide) clearTimeout(hide); };
  }, []);
  return (
    <div className="egg" role="status" aria-live="polite">
      {toast && <p key={toast.key}><span className="pn">Easter egg found · {toast.n} of {toast.total}</span>{toast.text}</p>}
    </div>
  );
}

