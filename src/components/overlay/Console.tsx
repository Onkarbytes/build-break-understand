"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MODULES } from "@/lib/probe";
import { VERSION } from "@/lib/brand";
import { buildLog } from "@/lib/buildinfo";
import { award, EGGS, EGG_TOTAL, foundEggs } from "@/lib/eggs";
import { openOverlay } from "@/lib/overlay";
import { tier } from "@/lib/perf";
import { useExit } from "@/lib/useExit";
import { SOCIALS } from "@/lib/socials";
import { callsign, firstVisit, visited } from "@/lib/visits";

/*
 * Ground control: a small terminal over any page. Opened with "/" (or "`"), the >_ button in the nav, or the footer.
 * Everything it prints is real: module descriptions, published entries (from /api/entries), a measured ping,
 * the build's own git log, and what this browser has stored locally. Nothing is sent anywhere.
 */

type Line = { id: number; kind: "in" | "out" | "dim" | "err" | "ok" | "head"; node: React.ReactNode };
interface Item { kind: string; slug: string; title: string; when: string; summary: string; tags: string[]; discipline: string }

const HELP: [string, string, string][] = [
  ["ls", "", "list the six modules"],
  ["open", "<module>", "go to a module (cd works too)"],
  ["cat", "<module>", "what a module is for"],
  ["orbit", "", "back to the exploded probe"],
  ["latest", "", "newest entries in the log"],
  ["search", "<words>", "search everything published"],
  ["ping", "", "measure the uplink to this site"],
  ["status", "", "version, build, renderer, your progress"],
  ["git log", "", "the last changes to this site"],
  ["whoami", "", "who this site thinks you are"],
  ["eggs", "", "easter eggs found so far"],
  ["patch", "", "your mission patch"],
  ["break", "", "break this page, then understand it"],
  ["socials", "", "where BBU posts"],
  ["clear", "", "wipe the screen (exit closes)"],
];
const COMMANDS = ["help", "ls", "open", "cd", "cat", "orbit", "latest", "search", "grep", "ping", "status", "git", "whoami", "eggs", "patch", "break", "socials", "clear", "exit", "history", "pwd", "date", "uname", "echo"];
const PROMPT = "visitor@bbu:~$";

/** "journal", "Journal", "solar", "4", "module 04" all find the Solar arrays / Journal module. */
function findModule(q: string) {
  const s = q.toLowerCase().replace(/^\/+|\/+$/g, "").replace(/^module\s*/, "");
  if (!s) return -1;
  const n = Number(s);
  if (Number.isInteger(n) && n >= 1 && n <= MODULES.length) return n - 1;
  return MODULES.findIndex((m) => m.slug === s || m.section.toLowerCase() === s || m.part.toLowerCase().split(" · ")[1].split(" ").some((w) => w.startsWith(s) && s.length >= 3));
}

const pad = (s: string, n: number) => s + " ".repeat(Math.max(1, n - s.length));

export default function Console() {
  const [open, setOpen] = useState(false);
  const { shown, leaving } = useExit(open);
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const hist = useRef<string[]>([]);
  const hi = useRef(-1);
  const nextId = useRef(0);
  const items = useRef<Item[] | null>(null);
  const booted = useRef(0);
  const opener = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const path = usePathname() ?? "/";

  const print = useCallback((kind: Line["kind"], node: React.ReactNode) => {
    setLines((l) => [...l.slice(-160), { id: nextId.current++, kind, node }]);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    const o = opener.current; opener.current = null;
    if (o?.isConnected) o.focus({ preventScroll: true });
  }, []);

  // open from anywhere (lib/overlay)
  useEffect(() => {
    const on = () => {
      opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      setOpen(true);
    };
    window.addEventListener("bbu:console", on);
    return () => window.removeEventListener("bbu:console", on);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("console-open", open);
    window.dispatchEvent(new CustomEvent("bbu:lock", { detail: { who: "console", on: open } }));
    if (!open) return;
    inputRef.current?.focus({ preventScroll: true });
    if (!booted.current++) {
      const head = buildLog()[0];
      print("head", "BBU GROUND CONTROL");
      print("dim", `Probe software ${VERSION}${head ? ` · build ${head.h} (${head.d})` : ""} · uplink open`);
      print("out", <>Type <Cmd c="help" /> for commands, <Cmd c="exit" /> or Esc to close. Tab completes what you type.</>);
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      // keep Tab inside the console while it's open (Tab in a non-empty input completes instead; see onKey)
      if (e.key !== "Tab" || e.defaultPrevented) return;
      const win = inputRef.current?.closest(".kon-win");
      const f = win ? [...win.querySelectorAll<HTMLElement>("a, button, input")] : [];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, close, print]);

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); }, [lines]);

  /** Navigate: on the landing, modules fly the camera (Landing listens for bbu:goto); elsewhere, a normal route change. */
  const go = useCallback((i: number) => {
    close();
    if (path === "/") window.dispatchEvent(new CustomEvent("bbu:goto", { detail: i }));
    else router.push(`/${MODULES[i].slug}`);
  }, [close, path, router]);

  const loadItems = useCallback(async () => {
    if (items.current) return items.current;
    const r = await fetch("/api/entries", { headers: { Accept: "application/json" } });
    const j = (await r.json()) as { items?: Item[]; error?: string };
    if (!r.ok) throw new Error(j.error ?? "The log is unreachable right now.");
    items.current = j.items ?? [];
    return items.current;
  }, []);

  /** An entry as a clickable line. */
  const entryLine = useCallback((e: Item) => (
    <a href={`/${e.kind}/${e.slug}`} onClick={(ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); close(); router.push(`/${e.kind}/${e.slug}`); }}>
      <span className="k-dim">{pad(e.when, 13)}{pad(e.kind, 10)}</span>{e.title}
    </a>
  ), [close, router]);

  function Cmd({ c }: { c: string }) {
    return <button type="button" className="k-cmd" onClick={() => { void run(c); inputRef.current?.focus(); }}>{c}</button>;
  }

  const run = async (raw: string) => {
    const text = raw.trim();
    print("in", <><span className="k-prompt">{PROMPT}</span> {text}</>);
    if (!text) return;
    hist.current = [...hist.current.filter((h) => h !== text), text].slice(-40);
    hi.current = -1;
    const [c0, ...args] = text.split(/\s+/);
    const cmd = c0.toLowerCase();
    const arg = args.join(" ");

    switch (cmd) {
      case "help": case "?": case "man":
        print("out", <span className="k-table">{HELP.map(([c, a, d]) => <span key={c}>{a ? <span className="k-cmd k-static">{c} {a}</span> : <Cmd c={c} />}<span className="k-dim">{d}</span></span>)}</span>);
        print("dim", "Some commands aren't on this list.");
        return;
      case "ls": case "modules": case "dir":
        print("out", <span className="k-table">{MODULES.map((m, i) => (
          <span key={m.slug}><button type="button" className="k-cmd" onClick={() => go(i)}>{m.slug}/</button><span className="k-dim">{m.part}{m.upcoming ? <span className="k-tag">upcoming</span> : null}</span></span>
        ))}</span>);
        return;
      case "open": case "cd": case "goto": {
        if (!arg || arg === "~" || arg === "/" || arg === ".." || arg === "home" || arg === "orbit") { openOrbit(); return; }
        const i = findModule(arg);
        if (i < 0) { print("err", `No module called "${arg}". Try ls.`); return; }
        print("ok", `Opening ${MODULES[i].section}…`);
        setTimeout(() => go(i), 280);
        return;
      }
      case "cat": case "describe": {
        const i = findModule(arg);
        if (i < 0) { print("err", arg ? `cat: ${arg}: no such module` : "cat: which module? Try cat journal."); return; }
        const m = MODULES[i];
        print("head", `${m.part} → ${m.section}${m.upcoming ? " (upcoming)" : ""}`);
        print("out", m.description);
        return;
      }
      case "orbit": case "home": openOrbit(); return;
      case "latest": case "log": case "news": {
        setBusy(true);
        try {
          const all = await loadItems();
          if (!all.length) print("dim", "Nothing published yet.");
          else all.slice(0, 6).forEach((e) => print("out", entryLine(e)));
        } catch (e) { print("err", (e as Error).message); }
        setBusy(false);
        return;
      }
      case "search": case "grep": case "find": {
        if (!arg) { print("err", `usage: ${cmd} <words>`); return; }
        setBusy(true);
        try {
          const words = arg.toLowerCase().split(/\s+/);
          const hits = (await loadItems()).filter((e) => {
            const hay = [e.title, e.summary, e.tags.join(" "), e.discipline, e.kind].join(" ").toLowerCase();
            return words.every((w) => hay.includes(w));
          });
          if (!hits.length) print("dim", `No entries match "${arg}". The log is still short; it grows as the work does.`);
          else { print("dim", `${hits.length} match${hits.length === 1 ? "" : "es"}`); hits.slice(0, 10).forEach((e) => print("out", entryLine(e))); }
        } catch (e) { print("err", (e as Error).message); }
        setBusy(false);
        return;
      }
      case "ping": {
        setBusy(true);
        const host = window.location.host, times: number[] = [];
        print("dim", `PING ${host}`);
        for (let seq = 1; seq <= 4; seq++) {
          const t0 = performance.now();
          try {
            const r = await fetch(`/api/ping?seq=${seq}`, { cache: "no-store" });
            const body = await r.text();
            const ms = performance.now() - t0; times.push(ms);
            print("out", `${body.length} bytes from ${host}: seq=${seq} time=${ms.toFixed(1)} ms`);
          } catch { print("err", `seq=${seq}: request timed out`); }
          await new Promise((r) => setTimeout(r, 260));
        }
        if (times.length) print("ok", `${times.length}/4 received · min ${Math.min(...times).toFixed(1)} · avg ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1)} · max ${Math.max(...times).toFixed(1)} ms`);
        setBusy(false);
        return;
      }
      case "status": case "uptime": {
        const head = buildLog()[0];
        const up = Math.round(performance.now() / 1000);
        const rows: [string, string][] = [
          ["software", `Probe ${VERSION}${head ? ` · build ${head.h}, ${head.d}` : ""}`],
          ["renderer", `${tier()} tier${tier() === "lite" ? " (fewer particles, no post-processing)" : ""} · add ?lite or ?full to switch`],
          ["motion", window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced (your system setting)" : "full"],
          ["uplink", navigator.onLine ? "online" : "offline"],
          ["session", `${Math.floor(up / 60)}m ${up % 60}s on this page`],
          ["modules", `${visited().length} of ${MODULES.length} visited`],
          ["eggs", `${foundEggs().length} of ${EGG_TOTAL} found`],
        ];
        print("out", <span className="k-table">{rows.map(([k, v]) => <span key={k}><span className="k-dim">{k}</span><span>{v}</span></span>)}</span>);
        return;
      }
      case "git": case "changelog": case "history": {
        if (cmd === "history") { print("out", <span className="k-table">{hist.current.map((h, i) => <span key={i}><span className="k-dim">{i + 1}</span><span>{h}</span></span>)}</span>); return; }
        if (cmd === "git" && args[0] !== "log") { print("err", `git: '${args[0] ?? ""}' isn't available here. Try git log.`); return; }
        const log = buildLog();
        if (!log.length) { print("dim", "This build was made without git history, so there's no log to show."); return; }
        print("out", <span className="k-table">{log.map((c) => <span key={c.h}><span className="k-sha">{c.h}</span><span><span className="k-dim">{c.d}</span>  {c.s}</span></span>)}</span>);
        print("dim", <>Full history: <a href="https://github.com/Onkarbytes/build-break-understand/commits/main" target="_blank" rel="noreferrer">github.com/Onkarbytes/build-break-understand ↗</a></>);
        return;
      }
      case "whoami": {
        const v = visited();
        print("out", <span className="k-table">
          <span><span className="k-dim">callsign</span><span>{callsign()}</span></span>
          <span><span className="k-dim">crew since</span><span>{firstVisit()}</span></span>
          <span><span className="k-dim">visited</span><span>{v.length ? v.join(", ") : "no modules yet"}</span></span>
        </span>);
        print("dim", "Kept in this browser only. Nothing about you leaves it.");
        return;
      }
      case "eggs": {
        const f = foundEggs();
        print("out", `${f.length} of ${EGG_TOTAL} found.`);
        print("out", <span className="k-table">{Object.entries(EGGS).map(([id, e]) => <span key={id}>{f.includes(id) ? <><span className="k-ok">✓</span><span>{e.text}</span></> : <><span className="k-dim">·</span><span className="k-dim">{e.hint}</span></>}</span>)}</span>);
        return;
      }
      case "patch": close(); setTimeout(() => openOverlay("patch"), 60); return;
      case "break": case "smash": case "crash":
        print("ok", "Brace for impact.");
        setTimeout(() => { close(); openOverlay("break"); }, 380);
        return;
      case "rm":
        if (/-\w*r\w*f|-\w*f\w*r/.test(arg)) {
          print("err", `rm: removing ${args[args.length - 1] ?? "/"}… no. Breaking it instead.`);
          setTimeout(() => { close(); openOverlay("break"); }, 700);
        } else print("err", "rm: nothing here is yours to delete.");
        return;
      case "sudo": case "su": case "doas":
        print("err", `${cmd}: permission denied. This lab runs on curiosity, not root.`);
        award("root");
        return;
      case "socials": case "links": case "contact":
        if (cmd === "contact") { const i = MODULES.findIndex((m) => m.slug === "contact"); print("ok", "Pointing the antenna home…"); setTimeout(() => go(i), 280); return; }
        print("out", <span className="k-table">{SOCIALS.map((s) => <span key={s.label}><a href={s.href} target="_blank" rel="noreferrer">{s.label} ↗</a><span className="k-dim">{s.detail}</span></span>)}</span>);
        return;
      case "pwd": print("out", path); return;
      case "date": print("out", new Date().toString()); return;
      case "uname": print("out", `BBU probe software ${VERSION} · Next.js 16 · React Three Fiber 9 · three.js 0.187 · Cloudflare Workers`); return;
      case "echo": print("out", arg); return;
      case "clear": case "cls": setLines([]); return;
      case "exit": case "quit": case "q": case ":q": case ":wq": close(); return;
      case "hello": case "hi": case "hey": print("out", "Hello. Signal received loud and clear."); return;
      case "vim": case "vi": case "emacs": case "nano": print("dim", `${cmd} isn't installed. You'd never have left anyway.`); return;
      case "make": print("err", `make: *** No rule to make target '${arg || "sense"}'. Build something first.`); return;
      default:
        print("err", `${c0}: command not found. Type help.`);
    }
  };

  function openOrbit() {
    print("ok", "Returning to orbit…");
    setTimeout(() => {
      close();
      if (path === "/") window.dispatchEvent(new CustomEvent("bbu:orbit"));
      else router.push("/?at=orbit");
    }, 280);
  }

  const complete = () => {
    const parts = input.split(/\s+/);
    if (parts.length <= 1) {
      const hits = COMMANDS.filter((c) => c.startsWith(parts[0].toLowerCase()));
      if (hits.length === 1) setInput(hits[0] + " ");
      else if (hits.length > 1) print("dim", hits.join("  "));
      return;
    }
    const last = parts[parts.length - 1].toLowerCase();
    const hits = MODULES.map((m) => m.slug).filter((s) => s.startsWith(last));
    if (hits.length === 1) setInput([...parts.slice(0, -1), hits[0]].join(" "));
    else if (hits.length > 1) print("dim", hits.join("  "));
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab" && !e.shiftKey && input.trim()) { e.preventDefault(); complete(); return; }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const h = hist.current; if (!h.length) return;
      e.preventDefault();
      hi.current = e.key === "ArrowUp" ? (hi.current < 0 ? h.length - 1 : Math.max(0, hi.current - 1)) : (hi.current < 0 ? -1 : hi.current + 1);
      if (hi.current >= h.length) hi.current = -1;
      setInput(hi.current < 0 ? "" : h[hi.current]);
      return;
    }
    if (e.key === "l" && e.ctrlKey) { e.preventDefault(); setLines([]); }
  };

  return (
    <div className={`kon${leaving ? " out" : ""}`} hidden={!shown} inert={leaving} data-lenis-prevent>
      <button type="button" className="kon-scrim" aria-label="Close console" tabIndex={-1} onClick={close} />
      <section className="kon-win" role="dialog" aria-modal="true" aria-labelledby="kon-h">
        <header className="kon-bar">
          <span className="kon-dots" aria-hidden="true"><i /><i /><i /></span>
          <h2 id="kon-h">Ground control</h2>
          <span className="kon-state" aria-hidden="true"><i className={busy ? "busy" : ""} />{busy ? "Transmitting" : "Uplink open"}</span>
          <button type="button" className="kon-x" onClick={close}>Close <kbd>Esc</kbd></button>
        </header>
        <div className="kon-out" ref={scroller} role="log" aria-live="polite" onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button") && !window.getSelection()?.toString()) inputRef.current?.focus(); }}>
          {lines.map((l) => <div key={l.id} className={`kl kl-${l.kind}`}>{l.node}</div>)}
        </div>
        <form className="kon-in" onSubmit={(e) => { e.preventDefault(); if (busy) return; const v = input; setInput(""); void run(v); }}>
          <label htmlFor="kon-input" className="k-prompt">{PROMPT}</label>
          <input
            id="kon-input" ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey}
            autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" aria-describedby="kon-help"
          />
          <span id="kon-help" className="sr-only">Type a command and press Enter. Type help for the list.</span>
        </form>
      </section>
    </div>
  );
}
