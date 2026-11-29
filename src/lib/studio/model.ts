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
  draft: boolean;
}

/** A post as the Studio sees it. `id` is the file name without .md (may carry an old date prefix). */
export interface PostMeta extends PostFields {
  kind: Kind;
  id: string;
  slug: string;
  words: number;
  edited: number; // ms since epoch
}
export interface PostDoc extends PostMeta {
  body: string;
}

export interface MediaItem {
  name: string;
  url: string;
  bytes: number;
  edited: number;
  usedIn: { kind: Kind; id: string; title: string }[];
}

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "untitled";

export const countWords = (md: string) =>
  md.replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/https?:\/\/\S+/g, " ")
    .split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
