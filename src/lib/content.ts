import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { Marked, type Tokens } from "marked";
import { parseVideo, videoHtml, type Video } from "./embeds";

/**
 * Markdown content, read from /content at build time.
 *   content/projects/*.md   content/research/*.md   content/journal/*.md
 * Write posts in BBU Studio at /studio (`npm run dev`), or by hand from content/_templates/.
 * Files starting with "_" or "." are ignored. `draft: true` hides an entry in production.
 * Front matter is YAML. `links` is a list of `{ label, url }` (the older `- Label | https://...` form still works).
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
  /** Cover image path (e.g. /posts/cover.jpg), used at the top of the post and in link previews. */
  cover: string;
  /** Featured video from front matter, if any. */
  video: Video | null;
  /** Every YouTube/Instagram video in the entry (featured first), for the "discuss" links. */
  videos: Video[];
  draft: boolean;
  html: string;
  readingMinutes: number;
}

const ROOT = path.join(process.cwd(), "content");

export function parseFrontMatter(raw: string) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) return { data: {} as Record<string, unknown>, body: raw };
  try {
    // CORE_SCHEMA keeps dates as plain strings.
    const data = (yaml.load(m[1], { schema: yaml.CORE_SCHEMA }) ?? {}) as Record<string, unknown>;
    return { data, body: m[2] };
  } catch (err) {
    // Hand-written front matter often has an unquoted "a: b" in a summary. Read it the lenient way rather than failing the build.
    console.warn(`[content] front matter is not valid YAML, using the lenient reader: ${(err as Error).message.split("\n")[0]}`);
    return { data: lenient(m[1]), body: m[2] };
  }
}

/** The original line-based reader: `key: value`, `tags: [a, b]`, and `- item` lists. */
function lenient(src: string) {
  const data: Record<string, unknown> = {};
  let listKey: string | null = null;
  for (const line of src.split(/\r?\n/)) {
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
  return data;
}
const unquote = (v: string) => v.replace(/^["'](.*)["']$/, "$1");
export const str = (v: unknown, d = "") => (typeof v === "string" ? v.trim() || d : typeof v === "number" ? String(v) : d);

export function toLinks(v: unknown) {
  if (!Array.isArray(v)) return [];
  return v.map((l) => {
    if (typeof l === "string") {
      const [label, url] = l.split("|").map((s) => s.trim());
      return { label, url };
    }
    const o = (l ?? {}) as Record<string, unknown>;
    return { label: str(o.label), url: str(o.url) };
  }).filter((l) => l.label && l.url);
}

/** Renders Markdown; a paragraph that is only a YouTube/Instagram link becomes an embed. */
function render(body: string) {
  const found: Video[] = [];
  const md = new Marked({
    renderer: {
      paragraph({ tokens }: Tokens.Paragraph) {
        const only = tokens.filter((t) => !(t.type === "text" && !t.raw.trim()));
        if (only.length === 1) {
          const t = only[0];
          const url = t.type === "link" ? (t as Tokens.Link).href : t.type === "text" ? t.raw.trim() : "";
          const v = url ? parseVideo(url) : null;
          if (v) { found.push(v); return videoHtml(v) + "\n"; }
        }
        return false; // fall back to the default paragraph
      },
    },
  });
  return { html: md.parse(body, { async: false }) as string, found };
}

function load(kind: Kind): Entry[] {
  const dir = path.join(ROOT, kind);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(".md") && !f.startsWith("_") && !f.startsWith("."))
    .map((file) => {
      const { data, body } = parseFrontMatter(fs.readFileSync(path.join(dir, file), "utf8"));
      const slug = file.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
      const video = parseVideo(str(data.video));
      const { html, found } = render(body);
      const words = body.split(/\s+/).filter(Boolean).length;
      const videos = [video, ...found].filter((v): v is Video => !!v).filter((v, i, a) => a.findIndex((x) => x.url === v.url) === i);
      return {
        kind, slug,
        title: str(data.title, slug),
        date: str(data.date, file.slice(0, 10)),
        summary: str(data.summary),
        tags: Array.isArray(data.tags) ? data.tags.map((t) => str(t)).filter(Boolean) : [],
        status: str(data.status),
        discipline: str(data.discipline),
        links: toLinks(data.links),
        cover: str(data.cover),
        video, videos,
        draft: data.draft === true,
        html: video ? videoHtml(video) + html : html,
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
