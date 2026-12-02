/** Shared between the Studio UI and its API. No Node imports here. */
export type Kind = "journal" | "projects" | "research";
export const KINDS: Kind[] = ["journal", "projects", "research"];

export const KIND_LABEL: Record<Kind, { one: string; many: string; path: string }> = {
  journal: { one: "Journal entry", many: "Journal", path: "/journal" },
  projects: { one: "Project", many: "Projects", path: "/projects" },
  research: { one: "Research note", many: "Research", path: "/research" },
};

export const DISCIPLINES = ["AI / ML", "Offensive security", "Computational physics", "Systems", "Simulation & robotics", "Hardware"];

export const STATUSES: Partial<Record<Kind, { value: string; label: string }[]>> = {
  projects: [
    { value: "idea", label: "Idea" }, { value: "building", label: "Building" },
    { value: "shipped", label: "Shipped" }, { value: "paused", label: "Paused" },
  ],
  research: [
    { value: "question", label: "Open question" }, { value: "investigating", label: "Investigating" },
    { value: "concluded", label: "Concluded" },
  ],
};

/**
 * One thing that broke, logged on the post where it happened. Every published post's failures feed the
 * failure ledger (/failures). Write them in front matter (see content/README.md) or in Studio.
 */
export interface Failure {
  /** What broke, in one line. */
  what: string;
  /** Why it broke, if that's known. */
  why: string;
  /** What changed because of it. Empty until something did. */
  fix: string;
  status: FailureStatus;
  /** The part of the work it hit, in a word or two ("Landing intro", "Dev server"). Used as a filter. */
  area: string;
  /** Optional moment in the post's featured video where it happens, like "1:42". */
  t: string;
}
export type FailureStatus = "fixed" | "broke" | "unsolved";
export const FAILURE_STATUSES: { value: FailureStatus; label: string; hint: string }[] = [
  { value: "fixed", label: "Fixed", hint: "The fix shipped." },
  { value: "broke", label: "Still broken", hint: "Broken right now. The cause is known or being chased." },
  { value: "unsolved", label: "Unsolved", hint: "Broken, and nobody knows why yet. Help wanted." },
];

export interface PostFields {
  title: string;
  date: string;
  summary: string;
  status: string;
  discipline: string;
  tags: string[];
  cover: string;
  video: string;
  links: { label: string; url: string }[];
  /** What broke (see Failure). */
  failures: Failure[];
  /** The day this last changed in a way readers should know about (YYYY-MM-DD), or "" to use `date`. */
  updated: string;
  draft: boolean;
}

/** A post as the Studio sees it. `id` is the post's address within its section (the same as `slug`). */
export interface PostMeta extends PostFields {
  kind: Kind;
  id: string;
  slug: string;
  words: number;
  edited: number; // ms since epoch, last save
}
export interface PostDoc extends PostMeta {
  body: string;
}

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "untitled";

export const countWords = (md: string) =>
  md.replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/https?:\/\/\S+/g, " ")
    .split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
