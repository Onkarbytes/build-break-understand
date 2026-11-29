"use client";
import { useEffect } from "react";
import "./embeds.css";

/** Swaps a click-to-load placeholder (see src/lib/embeds.ts) for the real player. */
export default function Embeds() {
  useEffect(() => {
    const onClick = (ev: MouseEvent) => {
      const btn = (ev.target as Element | null)?.closest?.<HTMLButtonElement>("button.embed-play[data-embed]");
      if (!btn) return;
      const src = btn.dataset.embed!;
      const ok = /^https:\/\/(www\.youtube-nocookie\.com\/embed\/|www\.instagram\.com\/(p|reel|tv)\/)/.test(src);
      if (!ok) return;
      const f = document.createElement("iframe");
      f.src = src;
      f.title = btn.getAttribute("aria-label")?.replace(/^(Play|Load) /, "") ?? "Video";
      f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      f.allowFullscreen = true;
      f.referrerPolicy = "strict-origin-when-cross-origin";
      f.className = "embed-frame";
      btn.replaceWith(f);
      f.focus();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
