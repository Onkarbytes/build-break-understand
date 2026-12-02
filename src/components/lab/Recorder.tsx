"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtTime, parseT, type Mark } from "@/lib/timestamps";

/*
 * The flight recorder: a post's featured YouTube video with its log on a tape underneath. Every line of the post
 * that starts with a timestamp is a mark on the tape and a seek button in the text; failures logged at a moment
 * show as cracks. The player is YouTube's own (youtube-nocookie), loaded only on click, and driven over
 * postMessage, so no YouTube script runs on this site. `?t=1:42` opens the log at that moment.
 */

const YT = "https://www.youtube-nocookie.com";
export interface TapeFailure { id: string; t: number; what: string; status: string }

const STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800];
const pick = (span: number, most: number) => STEPS.find((s) => span / s <= most) ?? 3600;

export default function Recorder({ id, title, marks, failures }: { id: string; title: string; marks: Mark[]; failures: TapeFailure[] }) {
  const [loaded, setLoaded] = useState(false);
  const [start, setStart] = useState(0);
  const [now, setNow] = useState<number | null>(null);
  const [dur, setDur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [docked, setDocked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [src, setSrc] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const dockOff = useRef(false);
  const heard = useRef(false);

  const last = Math.max(0, ...marks.map((m) => m.t), ...failures.map((f) => f.t));
  const span = dur > 0 ? dur : Math.max(60, last * 1.08 + 20);
  const t = now ?? start;
  const active = marks.reduce((a, m, i) => (m.t <= t + 0.5 ? i : a), -1);
  const pct = (s: number) => `${Math.min(100, Math.max(0, (s / span) * 100))}%`;
  const ticks = useMemo(() => {
    const minor = pick(span, 40), major = pick(span, 8);
    const out: { s: number; major: boolean }[] = [];
    for (let s = 0; s <= span; s += minor) out.push({ s, major: s % major === 0 });
    return out;
  }, [span]);

  const send = useCallback((func: string, args: unknown[] = []) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args, id: 1, channel: "widget" }), YT);
  }, []);

  const load = useCallback((from: number) => {
    setStart(from);
    setSrc(`${YT}/embed/${id}?${new URLSearchParams({ enablejsapi: "1", origin: window.location.origin, autoplay: "1", rel: "0", playsinline: "1", start: String(Math.floor(from)) })}`);
    setLoaded(true);
  }, [id]);

  const seek = useCallback((sec: number) => {
    setNow(sec);
    dockOff.current = false;
    if (!loaded) { load(sec); return; }
    send("seekTo", [sec, true]);
    send("playVideo");
  }, [loaded, load, send]);

  // ?t= on arrival: start there, and bring that line of the log into view
  useEffect(() => {
    const t0 = parseT(new URLSearchParams(window.location.search).get("t"));
    if (Number.isNaN(t0)) return;
    setStart(t0); setNow(t0);
    const i = marks.reduce((a, m, k) => (m.t <= t0 + 0.5 ? k : a), -1);
    if (i < 0) return;
    const el = document.querySelector<HTMLElement>(`.tlog-line[data-t="${marks[i].t}"]`);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tm = setTimeout(() => el?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }), 500);
    return () => clearTimeout(tm);
  }, [marks]);

  // seek buttons in the post's text
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.<HTMLElement>(".tlog-ts[data-t]");
      if (!b) return;
      e.preventDefault();
      seek(Number(b.dataset.t));
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, [seek]);

  // the line being played is lit in the text
  useEffect(() => {
    const on = active >= 0 ? marks[active].t : null;
    document.querySelectorAll<HTMLElement>(".tlog-line[data-t]").forEach((el) => el.classList.toggle("is-now", on !== null && Number(el.dataset.t) === on));
  }, [active, marks]);

  // the player reports its time once it's told someone is listening
  useEffect(() => {
    if (!loaded) return;
    heard.current = false;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== YT || e.source !== frame.current?.contentWindow) return;
      let d: { event?: string; info?: { currentTime?: unknown; duration?: unknown; playerState?: unknown } } | null = null;
      try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      if (!d || typeof d !== "object") return;
      heard.current = true;
      const info = d.info;
      if (d.event === "infoDelivery" && info && typeof info === "object") {
        if (typeof info.currentTime === "number" && Number.isFinite(info.currentTime)) setNow(info.currentTime);
        if (typeof info.duration === "number" && info.duration > 0) setDur(info.duration);
        if (typeof info.playerState === "number") setPlaying(info.playerState === 1);
      }
    };
    window.addEventListener("message", onMsg);
    // it ignores "listening" until it's ready, so say it a few times
    let n = 0;
    const iv = setInterval(() => {
      if (heard.current || ++n > 30) { clearInterval(iv); return; }
      frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YT);
    }, 400);
    return () => { window.removeEventListener("message", onMsg); clearInterval(iv); };
  }, [loaded]);

  // once playing, the video follows you down the log as a small player
  useEffect(() => {
    const el = screen.current;
    if (!el || !loaded) return;
    const io = new IntersectionObserver(([e]) => setDocked(!e.isIntersecting && !dockOff.current), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [loaded]);

  const undock = () => { dockOff.current = true; setDocked(false); send("pauseVideo"); };
  const copy = async () => {
    const url = `${window.location.origin}${window.location.pathname}?t=${Math.floor(t)}`;
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked: nothing to do */ }
  };
  const tapeClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    seek(Math.round(((e.clientX - r.left) / r.width) * span));
  };

  return (
    <section className={`rec${loaded ? " is-loaded" : ""}`} aria-label="The video, with its log">
      <div className="rec-screen" ref={screen}>
        <div className={`rec-dock${docked ? " is-docked" : ""}`}>
          {loaded ? (
            <iframe
              ref={frame} src={src} title={`${title} (video)`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <button type="button" className="rec-play" onClick={() => load(start)} aria-label={start ? `Play the video from ${fmtTime(start)}` : "Play the video"}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" decoding="async" />
              <span className="embed-btn" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg></span>
              <span className="embed-note">YouTube · loads on click{start ? ` · from ${fmtTime(start)}` : ""}</span>
            </button>
          )}
          {docked && <button type="button" className="rec-undock" onClick={undock} aria-label="Pause and close the small player">Close</button>}
        </div>
      </div>

      <div className="rec-deck">
        <div className="rec-tape" onClick={tapeClick} aria-hidden="true">
          <div className="rec-ticks">{ticks.map((k) => <i key={k.s} className={`${k.major ? "is-major" : ""}${k.s / span > 0.94 ? " is-last" : ""}`} style={{ left: pct(k.s) }}>{k.major && <span>{fmtTime(k.s)}</span>}</i>)}</div>
          <div className="rec-fill" style={{ width: pct(t) }} />
          {failures.map((f) => (
            <span key={f.id} className={`rec-fail is-${f.status}`} style={{ left: pct(f.t) }} onClick={(e) => { e.stopPropagation(); seek(f.t); }}>
              <svg viewBox="0 0 12 30"><polyline points="6,0 6,8 2,12 9,17 4,22 6,24 6,30" /></svg>
            </span>
          ))}
          {marks.map((m, i) => (
            <span
              key={`${m.t}-${i}`} style={{ left: pct(m.t) }} onClick={(e) => { e.stopPropagation(); seek(m.t); }}
              // near either end the label hangs inwards, so it never runs off the screen
              className={`rec-mark${i === active ? " is-now" : ""}${m.t < t ? " is-past" : ""}${m.t / span > 0.75 ? " is-end" : m.t / span < 0.25 ? " is-start" : ""}`}
            >
              <span className="rec-tip">{m.label} {m.text}</span>
            </span>
          ))}
          <div className="rec-head" style={{ left: pct(t) }} />
        </div>
        <div className="rec-read">
          <span className={`rec-state${playing ? " is-on" : ""}`}><i aria-hidden="true" />{!loaded ? "Not loaded" : playing ? "Playing" : "Paused"}</span>
          <span className="rec-time">{fmtTime(t)}{dur ? <span> / {fmtTime(dur)}</span> : null}</span>
          <span className="rec-cur" aria-live="polite">{active >= 0 ? marks[active].text : `${marks.length} ${marks.length === 1 ? "entry" : "entries"} in the log below`}</span>
          <button type="button" className="rec-copy" onClick={copy}>{copied ? "Link copied" : "Copy link to this moment"}</button>
        </div>
        {failures.length > 0 && (
          <ul className="rec-fails" aria-label="Failures logged at a moment in the video">
            {failures.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => seek(f.t)}><b>{f.id}</b> at {fmtTime(f.t)}: {f.what}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
