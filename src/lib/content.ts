import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";

/**
 * Markdown content, read from /content at build time.
 *   content/projects/*.md   content/research/*.md   content/journal/*.md
 * Files starting with "_" are templates and are ignored. `draft: true` hides an entry in production.
 * Front matter is a small YAML subset: `key: value`, `tags: [a, b]`, and a `links:` list of `- Label | https://...`.
 */
export type Kind = "projects" | "research" | "journal";

export interface Entry {
  kind: Kind;
  slug: string;
  title: string;
  date: string; // YYYY-MM-DD
  summary: string;
  tags: string[];
  /** projects: idea | building | shipped | paused · research: question | investigating | concluded */
  status: string;
  discipline: string;
  links: { label: string; url: string }[];
  draft: boolean;
  html: string;
  readingMinutes: number;
}

const ROOT = path.join(process.cwd(), "content");

function parseFrontMatter(raw: string) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) return { data: {} as Record<string, unknown>, body: raw };
  const data: Record<string, unknown> = {};
  let listKey: string | null = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && listKey) { (data[listKey] as string[]).push(item[1].trim()); continue; }
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const [, key, value] = kv;
    listKey = null;
    if (value === "") { data[key] = []; listKey = key; continue; }
    if (value.startsWith("[") && value.endsWith("]")) { data[key] = value.slice(1, -1).split(",").map((v) => unquote(v.trim())).filter(Boolean); continue; }
    data[key] = value === "true" ? true : value === "false" ? false : unquote(value);
  }
  return { data, body: m[2] };
}
const unquote = (v: string) => v.replace(/^["'](.*)["']$/, "$1");
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);

function load(kind: Kind): Entry[] {
  const dir = path.join(ROOT, kind);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
    .map((file) => {
      const { data, body } = parseFrontMatter(fs.readFileSync(path.join(dir, file), "utf8"));
      const slug = file.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
      const links = (Array.isArray(data.links) ? (data.links as string[]) : []).map((l) => {
        const [label, url] = l.split("|").map((s) => s.trim());
        return { label, url };
      }).filter((l) => l.label && l.url);
      const words = body.split(/\s+/).filter(Boolean).length;
      return {
        kind, slug,
        title: str(data.title, slug),
        date: str(data.date, file.slice(0, 10)),
        summary: str(data.summary),
        tags: Array.isArray(data.tags) ? (data.tags as string[]) : [],
        status: str(data.status),
        discipline: str(data.discipline),
        links,
        draft: data.draft === true,
        html: marked.parse(body, { async: false }) as string,
        readingMinutes: Math.max(1, Math.round(words / 220)),
      };
    })
    .filter((e) => process.env.NODE_ENV !== "production" || !e.draft)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export const getEntries = (kind: Kind) => load(kind);
export const getEntry = (kind: Kind, slug: string) => load(kind).find((e) => e.slug === slug) ?? null;

export const fmtDate = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
