"use client";

import { usePathname, useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { MODULES } from "@/lib/probe";
import { VERSION } from "@/lib/brand";
import { buildLog } from "@/lib/buildinfo";
import { openChallenge, type ChallengeTarget } from "@/lib/challenge";
import { award, EGGS, EGG_TOTAL, foundEggs } from "@/lib/eggs";
import { openOverlay } from "@/lib/overlay";
import { tier } from "@/lib/perf";
import { isReading, setReading } from "@/lib/reading";
import { fmtTime } from "@/lib/timestamps";
import { useExit } from "@/lib/useExit";
import { SOCIALS } from "@/lib/socials";
import { callsign, firstVisit, visited } from "@/lib/visits";

/*
 * Ground control: a small terminal over any page. Opened with "/" (or "`"), the >_ button in the nav, or the footer.
 * Everything it prints is real: module descriptions, published entries, the failure ledger and the mission board
 * (from /api/entries), a measured ping, the build's own git log, and what this browser has stored locally.
 * Nothing is sent anywhere.
 */

type Line = { id: number; kind: "in" | "out" | "dim" | "err" | "ok" | "head"; node: React.ReactNode };
interface Item { kind: string; slug: string; title: string; when: string; summary: string; tags: string[]; discipline: string; log: number; video: string }
type FailStatus = "fixed" | "broke" | "unsolved";
interface Fail { id: string; what: string; status: FailStatus; area: string; t: number; post: { title: string; href: string } }
interface Mission { name: string; href: string; external: boolean; phase: string; status: string; signal: string; bars: number; ago: string; open: number }
interface Index { items: Item[]; failures: Fail[]; missions: Mission[] }

/** Help, grouped. `<arg>` is required (shown, not clickable); `[arg]` is optional, so the command runs as it is. */
const HELP: { group: string; rows: [string, string, string][] }[] = [
  { group: "Get around", rows: [
    ["ls", "", "list the six modules"],
    ["open", "<module>", "go to a module (cd works too)"],
    ["cat", "<module>", "what a module is for"],
    ["orbit", "", "back to the exploded probe"],
    ["blueprint", "[module]", "a link straight to one part of the probe"],
    ["read", "[on|off]", "the site as drawings, without the 3D"],
  ] },
  { group: "The record", rows: [
    ["latest", "", "newest entries in the log"],
    ["search", "<words>", "search everything published"],
    ["failures", "[open|fixed]", "what broke, and what got fixed"],
    ["missions", "", "what's being built, and how recently it moved"],
    ["videos", "", "videos with a log you can click through"],
    ["changelog", "", "the last changes to this site, by day"],
  ] },
  { group: "Talk back", rows: [
    ["challenge", "[words|F-001]", "dispute this page, a claim or a failure"],
    ["socials", "", "where BBU posts"],
  ] },
  { group: "Instruments", rows: [
    ["ping", "", "measure the uplink to this site"],
    ["status", "", "version, build, renderer, your progress"],
    ["whoami", "", "who this site thinks you are"],
  ] },
  { group: "Off duty", rows: [
    ["eggs", "", "easter eggs found so far"],
    ["patch", "", "your mission patch"],
    ["break", "", "break this page, then understand it"],
    ["clear", "", "wipe the screen (exit closes)"],
  ] },
];
const COMMANDS = [
  "help", "ls", "open", "cd", "cat", "orbit", "blueprint", "read", "latest", "search", "grep", "failures", "ledger", "missions", "board",
  "videos", "changelog", "challenge", "ping", "status", "git", "whoami", "eggs", "patch", "break", "socials", "clear", "exit", "history",
  "pwd", "date", "uname", "echo",
];
/** What Tab offers after a command. */
const ARGS: Record<string, string[]> = {
  failures: ["open", "fixed", "broke", "unsolved"], ledger: ["open", "fixed", "broke", "unsolved"], read: ["on", "off"],
};
const FAIL_LABEL: Record<FailStatus, string> = { fixed: "Fixed", broke: "Still broken", unsolved: "Unsolved" };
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
const pageTitle = () => document.title.replace(/\s*·\s*BBU\s*$/, "");
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
/** The same target the ledger's own "Challenge this" button uses. */
const failTarget = (f: Fail): ChallengeTarget => ({
  quote: f.what, title: `${f.id}: ${f.what}`, url: `/failures#${f.id}`, where: `Failure ${f.id}, logged in ${f.post.title}`,
  reason: f.status === "fixed" ? "better" : "wrong",
});

/**
 * The ledger as one line of fracture, oldest failure on the left: fixed ones stapled shut, open ones lit (signal
 * blue while broken, amber while nobody knows why). The rows printed under it say the same thing in words.
 */
function Fault({ list }: { list: Fail[] }) {
  const pts = [...list].reverse();
  const step = 30, W = Math.max(120, pts.length * step + 24), H = 30, MID = 15;
  let seed = 0x2f6b;
  const R = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const nodes = pts.map((f, i) => ({ f, x: 12 + i * step + step / 2, y: MID + (R() - 0.5) * 10 }));
  let d = `M0,${MID}`;
  let px = 0;
  for (const n of nodes) {
    // two jags between nodes, so it reads as a crack rather than a chart
    for (const k of [1, 2]) d += ` L${(px + ((n.x - px) * k) / 3).toFixed(1)},${(MID + (R() - 0.5) * 9).toFixed(1)}`;
    d += ` L${n.x.toFixed(1)},${n.y.toFixed(1)}`;
    px = n.x;
  }
  d += ` L${(px + (W - px) / 2).toFixed(1)},${(MID + (R() - 0.5) * 8).toFixed(1)} L${W},${MID}`;
  return (
    <svg className="k-fault" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} aria-hidden="true">
      <path className="k-fault-line" d={d} />
      {nodes.map(({ f, x, y }) => (
        <g key={f.id} className={`k-fn is-${f.status}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          {f.status === "fixed" ? <><line x1="-5" y1="-7" x2="-5" y2="7" /><line x1="5" y1="-7" x2="5" y2="7" /><circle r="2.6" /></>
            : f.status === "broke" ? <><circle r="7" className="k-fn-halo" /><circle r="3.4" /></>
            : <rect x="-3.2" y="-3.2" width="6.4" height="6.4" transform="rotate(45)" />}
        </g>
      ))}
    </svg>
  );
}

/** Signal strength as three bars, like the mission board's. */
const Bars = ({ n }: { n: number }) => <span className="k-bars" aria-hidden="true">{[1, 2, 3].map((b) => <i key={b} className={b <= n ? "on" : ""} />)}</span>;

export default function Console() {
  const [open, setOpen] = useState(false);
  const { shown, leaving } = useExit(open);
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const hist = useRef<string[]>([]);
  const hi = useRef(-1);
  const nextId = useRef(0);
  const index = useRef<Index | null>(null);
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

  const loadIndex = useCallback(async () => {
    if (index.current) return index.current;
    const r = await fetch("/api/entries", { headers: { Accept: "application/json" } });
    const j = (await r.json()) as Partial<Index> & { error?: string };
    if (!r.ok) throw new Error(j.error ?? "The log is unreachable right now.");
    index.current = { items: j.items ?? [], failures: j.failures ?? [], missions: j.missions ?? [] };
    return index.current;
  }, []);
  const loadItems = useCallback(async () => (await loadIndex()).items, [loadIndex]);

  /** A same-site link that closes the console and navigates (Cmd/Ctrl-click still opens a tab). */
  const siteLink = useCallback((href: string, body: React.ReactNode, cls?: string) => (
    <a href={href} className={cls} onClick={(ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); close(); router.push(href); }}>{body}</a>
  ), [close, router]);

  /** Fly to one part of the probe: on the landing directly, from anywhere else through its blueprint link. */
  const showPart = useCallback((i: number) => {
    close();
    if (path === "/") window.dispatchEvent(new CustomEvent("bbu:goto", { detail: i }));
    else router.push(`/?part=${MODULES[i].slug}`);
  }, [close, path, router]);

  const copy = useCallback(async (text: string) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
  }, []);

  /** An entry as a clickable line. */
  const entryLine = useCallback((e: Item) => (
    <a href={`/${e.kind}/${e.slug}`} onClick={(ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); close(); router.push(`/${e.kind}/${e.slug}`); }}>
      <span className="k-dim">{pad(e.when, 13)}{pad(e.kind, 10)}</span>{e.title}
    </a>
  ), [close, router]);

  function Cmd({ c, label }: { c: string; label?: string }) {
    return <button type="button" className="k-cmd" onClick={() => { void run(c); inputRef.current?.focus(); }}>{label ?? c}</button>;
  }

  /** Copies a link and says so in place. */
  function CopyBtn({ text }: { text: string }) {
    const [done, setDone] = useState<"" | "ok" | "no">("");
    return (
      <button type="button" className="k-cmd k-copy" onClick={async () => { setDone((await copy(text)) ? "ok" : "no"); setTimeout(() => setDone(""), 2000); }}>
        {done === "ok" ? "copied" : done === "no" ? "copy blocked" : "copy"}
      </button>
    );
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
        print("out", <span className="k-table">{HELP.map((g) => (
          <Fragment key={g.group}>
            <span className="k-group">{g.group}</span>
            {g.rows.map(([c, a, d]) => (
              <span key={c}>
                {a.startsWith("<") ? <span className="k-cmd k-static">{c} {a}</span> : <span><Cmd c={c} />{a ? <span className="k-dim"> {a}</span> : null}</span>}
                <span className="k-dim">{d}</span>
              </span>
            ))}
          </Fragment>
        ))}</span>);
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
      case "failures": case "ledger": case "broke": case "fails": {
        setBusy(true);
        try {
          const all = (await loadIndex()).failures;
          const q = arg.toLowerCase();
          const num = /^f-?(\d{1,4})$/.exec(q)?.[1];
          const one = num ? all.find((f) => f.id === `F-${num.padStart(3, "0")}`) : undefined;
          if (num && !one) { print("err", `failures: there's no F-${num.padStart(3, "0")} in the ledger (it has ${all.length}).`); return; }
          if (one) {
            print("head", `${one.id} · ${FAIL_LABEL[one.status]}`);
            print("out", one.what);
            print("out", <span className="k-table">
              {one.area ? <span><span className="k-dim">area</span><span>{one.area}</span></span> : null}
              <span><span className="k-dim">logged in</span>{siteLink(one.post.href, one.post.title)}</span>
              {one.t >= 0 ? <span><span className="k-dim">on video</span>{siteLink(`${one.post.href}?t=${one.t}`, `at ${fmtTime(one.t)}`)}</span> : null}
            </span>);
            print("out", <>{siteLink(`/failures#${one.id}`, "Open it in the ledger")} <span className="k-dim">·</span> <Cmd c={`challenge ${one.id}`} label="challenge it" /></>);
            return;
          }
          const want: FailStatus[] | null = !q || q === "all" ? null : q === "open" ? ["broke", "unsolved"] : q === "fixed" || q === "broke" || q === "unsolved" ? [q] : [];
          if (want && !want.length) { print("err", `failures: '${arg}' isn't a filter. Try failures open, failures fixed, or an id like F-001.`); return; }
          if (!all.length) { print("dim", "Nothing has broken on the record yet. It will."); return; }
          const n = (s: FailStatus) => all.filter((f) => f.status === s).length;
          print("head", "Failure ledger");
          print("dim", [`${all.length} logged`, `${n("fixed")} fixed`, n("broke") && `${n("broke")} still broken`, n("unsolved") && `${n("unsolved")} unsolved`].filter(Boolean).join(" · "));
          print("out", <Fault list={all} />);
          const shown = want ? all.filter((f) => want.includes(f.status)) : all;
          if (!shown.length) print("dim", q === "open" ? "Nothing is open right now. That won't last." : `Nothing ${q} right now.`);
          shown.slice(0, 12).forEach((f) => print("out", siteLink(`/failures#${f.id}`, (
            <span className="k-fail"><span className="k-sha">{f.id}</span><span className={`k-st is-${f.status}`}><i aria-hidden="true" />{FAIL_LABEL[f.status]}</span><span className="k-what">{f.what}</span></span>
          ), "k-row")));
          if (shown.length > 12) print("dim", `and ${shown.length - 12} more.`);
          print("dim", <>The whole record, with why and the fix: {siteLink(want ? `/failures?status=${want.length === 1 ? want[0] : "broke"}` : "/failures", "/failures")}. Type a number (failures F-001) for one.</>);
        } catch (e) { print("err", (e as Error).message); } finally { setBusy(false); }
        return;
      }
      case "missions": case "board": case "projects-board": {
        setBusy(true);
        try {
          const ms = (await loadIndex()).missions;
          if (!ms.length) { print("dim", "No missions on the board yet."); return; }
          print("head", "Mission board");
          print("dim", `${ms.length} ${ms.length === 1 ? "mission" : "missions"} · ${ms.filter((m) => m.bars === 3).length} live. Altitude is freshness: the longer since an update, the weaker the signal.`);
          print("out", <span className="k-table">{ms.map((m) => (
            <span key={m.href}>
              <span className="k-sig"><Bars n={m.bars} />{m.signal}</span>
              <span>
                {m.external ? <a href={m.href} target="_blank" rel="noreferrer">{m.name} ↗</a> : siteLink(m.href, m.name)}
                <span className="k-dim"> · {m.phase}{m.status && m.status !== m.phase ? ` (${m.status.toLowerCase()})` : ""}{m.ago ? ` · updated ${m.ago}` : " · not launched"}</span>
                {m.open > 0 ? <> <span className="k-st is-broke"><i aria-hidden="true" />{m.open} open {m.open === 1 ? "failure" : "failures"}</span></> : null}
              </span>
            </span>
          ))}</span>);
          print("dim", <>The board, with each mission&apos;s phase and a feed: {siteLink("/missions", "/missions")}</>);
        } catch (e) { print("err", (e as Error).message); } finally { setBusy(false); }
        return;
      }
      case "videos": case "tapes": case "vlogs": case "watch": {
        setBusy(true);
        try {
          const vids = (await loadItems()).filter((e) => e.video);
          if (!vids.length) {
            const yt = SOCIALS.find((x) => /youtube/i.test(x.label));
            print("dim", <>No posts with a video yet. Videos go up on {yt ? <a href={yt.href} target="_blank" rel="noreferrer">YouTube ↗</a> : "YouTube"} first.</>);
            return;
          }
          print("head", "Video logs");
          vids.slice(0, 10).forEach((e) => print("out", siteLink(`/${e.kind}/${e.slug}`, (
            <><span className="k-dim">{pad(e.when, 13)}</span><span className="k-tape">▶ {e.log ? `${e.log} ${e.log === 1 ? "mark" : "marks"}` : e.video}</span><span className="k-what">{e.title}</span></>
          ), "k-row")));
          print("dim", <>Click a line of a log and the video jumps there. All of them: {siteLink("/videos", "/videos")}</>);
        } catch (e) { print("err", (e as Error).message); } finally { setBusy(false); }
        return;
      }
      case "challenge": case "dispute": case "object": case "objection": {
        const id = /^f-?\d+$/i.test(arg) ? `F-${arg.replace(/\D/g, "").padStart(3, "0")}` : "";
        if (id) {
          setBusy(true);
          let f: Fail | undefined;
          try { f = (await loadIndex()).failures.find((x) => x.id === id); } catch (e) { print("err", (e as Error).message); setBusy(false); return; }
          setBusy(false);
          if (!f) { print("err", `challenge: there's no ${id} in the ledger. Try failures.`); return; }
          print("ok", `Opening an anomaly report on ${id}…`);
          const t = failTarget(f);
          setTimeout(() => { close(); setTimeout(() => openChallenge(t), 60); }, 280);
          return;
        }
        const t: ChallengeTarget = { title: path === "/" ? "The landing page" : pageTitle(), url: window.location.pathname, ...(arg ? { quote: arg } : {}) };
        print("ok", arg ? "Opening an anomaly report on that claim…" : "Opening an anomaly report on this page…");
        setTimeout(() => { close(); setTimeout(() => openChallenge(t), 60); }, 280);
        return;
      }
      case "read": case "reading": case "drawings": {
        const want = arg === "on" ? true : arg === "off" ? false : arg ? null : !isReading();
        if (want === null) { print("err", "usage: read [on|off]"); return; }
        if (want === isReading()) { print("dim", `Reading mode is already ${want ? "on" : "off"}.`); return; }
        setReading(want);
        if (want) {
          print("ok", "Reading mode on: every 3D view is now a line drawing, and nothing uses WebGL.");
          if (path === "/") setTimeout(() => { close(); router.push("/read"); }, 380);
        } else {
          print("ok", "Reading mode off: the 3D is back.");
          if (path === "/read") setTimeout(() => { close(); router.push("/"); }, 380);
        }
        return;
      }
      case "blueprint": case "blueprints": case "part": case "bp": {
        const origin = window.location.origin;
        if (!arg) {
          print("head", "Blueprint");
          print("dim", "Every part of the probe has its own address. Open one, or copy its link.");
          print("out", <span className="k-table">{MODULES.map((m, i) => (
            <span key={m.slug}>
              <button type="button" className="k-cmd" onClick={() => showPart(i)}>{m.part.split(" · ")[1]?.toLowerCase() ?? m.slug}</button>
              <span><span className="k-dim">/?part={m.slug} · {m.section} · </span><CopyBtn text={`${origin}/?part=${m.slug}`} /></span>
            </span>
          ))}</span>);
          return;
        }
        const i = findModule(arg);
        if (i < 0) { print("err", `blueprint: no part called "${arg}". Try blueprint on its own for the list.`); return; }
        const m = MODULES[i], url = `${origin}/?part=${m.slug}`;
        const ok = await copy(url);
        print(ok ? "ok" : "out", ok ? `Link to the ${m.part.split(" · ")[1]?.toLowerCase() ?? m.slug} copied.` : `Link to the ${m.part.split(" · ")[1]?.toLowerCase() ?? m.slug}:`);
        print("out", <><span className="k-link">{url}</span> <span className="k-dim">·</span> <button type="button" className="k-cmd" onClick={() => showPart(i)}>show it on the probe</button></>);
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
      case "changelog": case "changes": case "whatsnew": {
        const log = buildLog();
        if (!log.length) { print("dim", "This build was made without git history, so there's no changelog to show."); return; }
        const days = [...new Set(log.map((c) => c.d))];
        print("head", "Changelog");
        print("dim", `The last ${log.length} ${log.length === 1 ? "change" : "changes"} to this site, over ${days.length} ${days.length === 1 ? "day" : "days"}. Read from git when this build was made.`);
        days.forEach((d) => print("out", (
          <span className="k-daygroup">
            <span className="k-day">{day(d)}</span>
            <span className="k-table">{log.filter((c) => c.d === d).map((c) => <span key={c.h}><span className="k-sha">{c.h}</span><span>{c.s}</span></span>)}</span>
          </span>
        )));
        print("dim", <>Every commit: <a href="https://github.com/Onkarbytes/build-break-understand/commits/main" target="_blank" rel="noreferrer">github.com/Onkarbytes/build-break-understand ↗</a></>);
        return;
      }
      case "git": case "history": {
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
