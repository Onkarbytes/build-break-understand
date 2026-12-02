/**
 * The mission board: every project and research note, placed on BBU's own cycle (Planned, Building, Broke,
 * Understood), with the day it last changed and a signal that fades as that day gets old.
 * Pure functions: the pages and the RSS feed pass in the entries and the clock.
 */

export type Phase = "planned" | "building" | "broke" | "understood";

export const PHASES: { key: Phase; label: string; note: string }[] = [
  { key: "planned", label: "Planned", note: "Decided on, not started." },
  { key: "building", label: "Building", note: "Work in progress." },
  { key: "broke", label: "Broke", note: "A failure on it is still open." },
  { key: "understood", label: "Understood", note: "Shipped or concluded, and explained." },
];

/**
 * Studio's statuses mapped onto the cycle. "Shipped" counts as understood because of the lab's own rule:
 * building something you can't explain doesn't count as done. "Broke" isn't a status anyone picks: a mission is
 * in it while a failure logged on it is still open (see open in missionsFrom).
 */
const BASE: Record<string, Phase> = {
  idea: "planned", question: "planned",
  building: "building", investigating: "building", paused: "building",
  shipped: "understood", concluded: "understood",
};
export const STATUS_LABEL: Record<string, string> = {
  idea: "Idea", building: "Building", shipped: "Shipped", paused: "Paused",
  question: "Open question", investigating: "Investigating", concluded: "Concluded",
};

export interface Signal { bars: 0 | 1 | 2 | 3; label: string; tone: "live" | "steady" | "fading" | "lost" | "none" }

/** Freshness of the last update. Thresholds are deliberately strict: a mission that goes quiet should look quiet. */
export function signalFor(days: number | null): Signal {
  if (days === null) return { bars: 0, label: "Not launched", tone: "none" };
  if (days <= 14) return { bars: 3, label: "Live", tone: "live" };
  if (days <= 45) return { bars: 2, label: "Steady", tone: "steady" };
  if (days <= 90) return { bars: 1, label: "Fading", tone: "fading" };
  return { bars: 0, label: "Lost signal", tone: "lost" };
}

export interface Mission {
  key: string;
  name: string;
  href: string;
  external?: boolean;
  kind: "projects" | "research";
  discipline: string;
  summary: string;
  phase: Phase;
  /** The status as written (Studio's wording), shown next to the phase. */
  status: string;
  paused: boolean;
  /** YYYY-MM-DD, or "" when nothing has happened yet. */
  updated: string;
  days: number | null;
  signal: Signal;
  /** Failures logged against it that are still broken or unsolved. */
  open: number;
  /** Defined in code rather than published as a post (see STANDING). */
  standing?: boolean;
}

/** What missionsFrom needs from a published entry. */
export interface MissionSource {
  kind: string; slug: string; title: string; summary: string; status: string; discipline: string;
  date: string; updated: string; tags: string[]; failures: { status: string }[];
}

/**
 * Missions that exist before any post describes them. Both are already declared on the site: Prometheus has its
 * own page (not started), and the landing says the site itself is what's being built. Publishing a project with
 * the same address (slug) replaces the standing entry.
 */
const STANDING = [
  {
    slug: "prometheus", name: "Prometheus", href: "/prometheus", kind: "projects" as const,
    discipline: "Computational science & simulation", status: "idea",
    summary: "Named for the one who stole fire. A computational science and simulation project, not started yet.",
    updated: () => "", tag: "",
  },
  {
    slug: "bbu-site", name: "This site", href: "https://github.com/Onkarbytes/build-break-understand", external: true, kind: "projects" as const,
    discipline: "Web & real-time 3D", status: "building",
    summary: "The lab's own home: a planet, a probe made of particles, and a page for every module. Built in the open.",
    // the last commit in this build: the site is updated every time it's deployed
    updated: (lastCommit: string) => lastCommit,
    // failures logged in posts tagged "web" are this site's
    tag: "web",
  },
];

const DAY = 86_400_000;
/** The lab keeps India time: "today" means the calendar day there, not "less than 24 hours ago". */
export const LAB_TZ = "Asia/Kolkata";
const labDay = (now: number) => new Date(now).toLocaleDateString("en-CA", { timeZone: LAB_TZ }); // YYYY-MM-DD
const daysSince = (iso: string, now: number) =>
  iso ? Math.max(0, Math.round((Date.parse(labDay(now)) - Date.parse(iso.slice(0, 10))) / DAY)) : null;
const isOpen = (f: { status: string }) => f.status === "broke" || f.status === "unsolved";

export function missionsFrom(entries: MissionSource[], now: number, lastCommit = ""): Mission[] {
  const out: Mission[] = [];
  for (const e of entries) {
    if (e.kind !== "projects" && e.kind !== "research") continue;
    const open = e.failures.filter(isOpen).length;
    const base = BASE[e.status] ?? (e.kind === "research" ? "planned" : "building");
    const updated = e.updated || e.date;
    const days = daysSince(updated, now);
    out.push({
      key: `${e.kind}/${e.slug}`, name: e.title, href: `/${e.kind}/${e.slug}`, kind: e.kind, discipline: e.discipline,
      summary: e.summary, phase: open && base !== "planned" ? "broke" : base, status: STATUS_LABEL[e.status] ?? "",
      paused: e.status === "paused", updated, days, signal: signalFor(days), open,
    });
  }
  for (const s of STANDING) {
    if (out.some((m) => m.key === `${s.kind}/${s.slug}`)) continue;
    const open = s.tag ? entries.filter((e) => e.tags.includes(s.tag)).flatMap((e) => e.failures).filter(isOpen).length : 0;
    const updated = s.updated(lastCommit);
    const days = daysSince(updated, now);
    const base = BASE[s.status];
    out.push({
      key: `${s.kind}/${s.slug}`, name: s.name, href: s.href, external: s.external, kind: s.kind, discipline: s.discipline,
      summary: s.summary, phase: open && base !== "planned" ? "broke" : base, status: STATUS_LABEL[s.status] ?? "",
      paused: false, updated, days, signal: signalFor(days), open, standing: true,
    });
  }
  // most recently active first; missions that haven't launched go last
  return out.sort((a, b) => (b.updated || "0").localeCompare(a.updated || "0") || a.name.localeCompare(b.name));
}

export const phaseIndex = (p: Phase) => PHASES.findIndex((x) => x.key === p);

/** "today", "yesterday", "12 days ago", "3 months ago". */
export function ago(days: number | null) {
  if (days === null) return "";
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 60) return `${days} days ago`;
  const months = Math.round(days / 30.4);
  return months < 24 ? `${months} months ago` : `${Math.round(days / 365)} years ago`;
}
