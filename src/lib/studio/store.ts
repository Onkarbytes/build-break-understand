import fs from "node:fs/promises";
import path from "node:path";
import yaml from "js-yaml";
import { parseFrontMatter, str, toLinks } from "@/lib/content";
import { countWords, KINDS, slugify, type Kind, type MediaItem, type PostDoc, type PostFields, type PostMeta } from "./model";

/**
 * Studio storage: posts are Markdown files in content/<kind>/, images live in public/posts/.
 * This is the local adapter. It only runs under `npm run dev` (see studioEnabled), so the
 * live site can never write files. A GitHub-backed adapter can replace it later with the same API.
 */
const ROOT = process.cwd();
const CONTENT = path.join(ROOT, "content");
export const MEDIA_DIR = path.join(ROOT, "public", "posts");
export const MEDIA_URL = "/posts/";

export const studioEnabled = () => process.env.NODE_ENV !== "production";

const isKind = (k: string): k is Kind => (KINDS as string[]).includes(k);
const safeId = (id: string) => /^[a-z0-9][a-z0-9-]{0,120}$/i.test(id);
const fileOf = (kind: Kind, id: string) => {
  if (!isKind(kind) || !safeId(id)) throw new StudioError(400, "Invalid post address.");
  return path.join(CONTENT, kind, `${id}.md`);
};

export class StudioError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function toFields(data: Record<string, unknown>, fallbackTitle: string, fallbackDate: string): PostFields {
  return {
    title: str(data.title, fallbackTitle),
    date: str(data.date, fallbackDate),
    summary: str(data.summary),
    status: str(data.status),
    discipline: str(data.discipline),
    tags: Array.isArray(data.tags) ? data.tags.map((t) => str(t)).filter(Boolean) : [],
    cover: str(data.cover),
    video: str(data.video),
    links: toLinks(data.links),
    draft: data.draft === true,
  };
}

async function readDoc(kind: Kind, id: string): Promise<PostDoc> {
  const file = fileOf(kind, id);
  let raw: string, stat;
  try { [raw, stat] = await Promise.all([fs.readFile(file, "utf8"), fs.stat(file)]); }
  catch { throw new StudioError(404, "That post doesn't exist any more."); }
  const { data, body } = parseFrontMatter(raw);
  const datePrefix = /^\d{4}-\d{2}-\d{2}/.exec(id)?.[0] ?? "";
  return {
    kind, id,
    slug: id.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
    ...toFields(data, id, datePrefix),
    body: body.replace(/^\s*\n/, ""),
    words: countWords(body),
    edited: stat.mtimeMs,
  };
}

export async function listPosts(): Promise<PostMeta[]> {
  const out: PostMeta[] = [];
  for (const kind of KINDS) {
    let files: string[] = [];
    try { files = await fs.readdir(path.join(CONTENT, kind)); } catch { /* folder missing */ }
    for (const f of files) {
      if (!f.endsWith(".md") || f.startsWith("_") || f.startsWith(".")) continue;
      const id = f.slice(0, -3);
      if (!safeId(id)) continue;
      const { body: _body, ...meta } = await readDoc(kind, id);
      void _body;
      out.push(meta);
    }
  }
  return out.sort((a, b) => b.edited - a.edited);
}

export const getPost = (kind: Kind, id: string) => readDoc(kind, id);

/** Front matter in a fixed, readable order. Empty values are left out. */
function serialize(f: PostFields, body: string) {
  const data: Record<string, unknown> = { title: f.title.trim() || "Untitled", date: f.date };
  if (f.summary.trim()) data.summary = f.summary.trim();
  if (f.status) data.status = f.status;
  if (f.discipline) data.discipline = f.discipline;
  const tags = f.tags.map((t) => t.trim()).filter(Boolean);
  if (tags.length) data.tags = tags;
  if (f.cover.trim()) data.cover = f.cover.trim();
  if (f.video.trim()) data.video = f.video.trim();
  const links = f.links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })).filter((l) => l.label && l.url);
  if (links.length) data.links = links;
  data.draft = f.draft;
  const fm = yaml.dump(data, { schema: yaml.CORE_SCHEMA, lineWidth: -1, flowLevel: -1, quotingType: '"' });
  return `---\n${fm}---\n\n${body.trim()}\n`;
}

async function exists(p: string) { try { await fs.access(p); return true; } catch { return false; } }

async function uniqueId(kind: Kind, base: string, except?: string) {
  let id = base, n = 2;
  while (id !== except && (await exists(fileOf(kind, id)))) id = `${base}-${n++}`;
  return id;
}

const today = () => new Date().toISOString().slice(0, 10);

export async function createPost(kind: Kind, title = ""): Promise<PostDoc> {
  if (!isKind(kind)) throw new StudioError(400, "Unknown section.");
  await fs.mkdir(path.join(CONTENT, kind), { recursive: true });
  const id = await uniqueId(kind, slugify(title || "untitled"));
  const fields: PostFields = {
    title: title || "Untitled", date: today(), summary: "",
    status: kind === "projects" ? "building" : kind === "research" ? "question" : "",
    discipline: kind === "journal" ? "" : "", tags: [], cover: "", video: "", links: [], draft: true,
  };
  await fs.writeFile(fileOf(kind, id), serialize(fields, ""), "utf8");
  return readDoc(kind, id);
}

/** Saves fields and body. If `slug` changed, the file is renamed (and the old address stops working). */
export async function savePost(kind: Kind, id: string, input: { fields: PostFields; body: string; slug?: string }): Promise<PostDoc> {
  const current = fileOf(kind, id);
  if (!(await exists(current))) throw new StudioError(404, "That post doesn't exist any more.");
  let nextId = id;
  if (input.slug !== undefined) {
    const wanted = slugify(input.slug);
    const currentSlug = id.replace(/^\d{4}-\d{2}-\d{2}-/, "");
    if (wanted !== currentSlug) nextId = await uniqueId(kind, wanted, id);
  }
  const target = fileOf(kind, nextId);
  await fs.writeFile(target, serialize(input.fields, input.body), "utf8");
  if (target !== current) await fs.unlink(current);
  return readDoc(kind, nextId);
}

export async function deletePost(kind: Kind, id: string) {
  const file = fileOf(kind, id);
  if (!(await exists(file))) throw new StudioError(404, "That post doesn't exist any more.");
  await fs.unlink(file);
}

/* ---------- Media ---------- */

const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".svg"]);
export const MAX_UPLOAD = 10 * 1024 * 1024;

export async function listMedia(): Promise<MediaItem[]> {
  let files: string[] = [];
  try { files = await fs.readdir(MEDIA_DIR); } catch { return []; }
  const posts = await Promise.all((await listPosts()).map((p) => getPost(p.kind, p.id)));
  const items: MediaItem[] = [];
  for (const name of files) {
    if (!IMAGE_EXT.has(path.extname(name).toLowerCase())) continue;
    const st = await fs.stat(path.join(MEDIA_DIR, name));
    const url = MEDIA_URL + name;
    items.push({
      name, url, bytes: st.size, edited: st.mtimeMs,
      usedIn: posts.filter((p) => p.cover === url || p.body.includes(url)).map((p) => ({ kind: p.kind, id: p.id, title: p.title })),
    });
  }
  return items.sort((a, b) => b.edited - a.edited);
}

export async function saveMedia(file: File): Promise<MediaItem> {
  const ext = path.extname(file.name).toLowerCase();
  if (!IMAGE_EXT.has(ext)) throw new StudioError(415, "Only images can be uploaded: PNG, JPG, WebP, GIF, AVIF or SVG.");
  if (file.size > MAX_UPLOAD) throw new StudioError(413, "That image is over 10 MB. Export a smaller version and try again.");
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  const base = slugify(path.basename(file.name, ext));
  let name = `${base}${ext}`, n = 2;
  while (await exists(path.join(MEDIA_DIR, name))) name = `${base}-${n++}${ext}`;
  await fs.writeFile(path.join(MEDIA_DIR, name), Buffer.from(await file.arrayBuffer()));
  const st = await fs.stat(path.join(MEDIA_DIR, name));
  return { name, url: MEDIA_URL + name, bytes: st.size, edited: st.mtimeMs, usedIn: [] };
}

export async function deleteMedia(name: string) {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name) || name.includes("..")) throw new StudioError(400, "Invalid file name.");
  const file = path.join(MEDIA_DIR, name);
  if (!(await exists(file))) throw new StudioError(404, "That image doesn't exist any more.");
  await fs.unlink(file);
}
