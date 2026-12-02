import "server-only";
import { parseVideo, type Video } from "@/lib/embeds";
import { videosIn } from "@/lib/render";
import { countWords, slugify, type Failure, type Kind, type PostDoc, type PostFields, type PostMeta } from "@/lib/studio/model";
import { db, type D1Statement } from "./client";

/**
 * All SQL for posts and videos. Every value goes in through bind() (?1, ?2 ...); no query is ever built by
 * concatenating input. Column and table names are fixed strings in this file.
 */
export class NotFound extends Error { constructor(msg = "That post doesn't exist any more.") { super(msg); } }

interface Row {
  id: number; kind: Kind; slug: string; title: string; date: string; summary: string; status: string;
  discipline: string; tags: string; cover: string; links: string; body: string; draft: number;
  created_at: number; updated_at: number; video_url: string | null; failures: string; updated: string;
}
const columns = (v2: boolean) => `SELECT p.id, p.kind, p.slug, p.title, p.date, p.summary, p.status, p.discipline, p.tags,
  p.cover, p.links, p.body, p.draft, p.created_at, p.updated_at, ${v2 ? "p.failures, p.updated" : "'[]' AS failures, '' AS updated"},
  v.url AS video_url FROM posts p LEFT JOIN videos v ON v.post_id = p.id AND v.featured = 1`;

/**
 * Migration 0002 adds the failures and updated columns. If the code reaches a database that hasn't had it yet
 * (merged before `npm run db:migrate:remote`), reads fall back to the old columns instead of taking the site down:
 * posts show with no failures until the migration runs. Writes still need it.
 */
let v2 = true;
async function rows(sql: (select: string) => D1Statement): Promise<Row[]> {
  try { return (await sql(columns(v2)).all<Row>()).results; } catch (e) {
    if (!v2 || !/no such column/i.test(String((e as Error)?.message ?? e))) throw e;
    v2 = false;
    console.warn("D1 is missing migration 0002 (failures, updated). Run: npm run db:migrate:remote");
    return (await sql(columns(false)).all<Row>()).results;
  }
}

const json = <T>(s: string, fallback: T): T => { try { return JSON.parse(s) as T; } catch { return fallback; } };

const STATUS = new Set(["fixed", "broke", "unsolved"]);
const str = (v: unknown) => (typeof v === "string" ? v : "");
/** Failures as stored (JSON). Anything malformed is dropped, so one bad row can't break the ledger. */
function toFailures(raw: string): Failure[] {
  const v = json<unknown>(raw, []);
  if (!Array.isArray(v)) return [];
  return v.flatMap((f): Failure[] => {
    if (!f || typeof f !== "object") return [];
    const o = f as Record<string, unknown>;
    const what = str(o.what).trim();
    if (!what) return [];
    const status = STATUS.has(str(o.status)) ? (str(o.status) as Failure["status"]) : "broke";
    return [{ what, why: str(o.why), fix: str(o.fix), status, area: str(o.area), t: str(o.t) }];
  });
}

/** A stored post in the shape the site and Studio use. */
export interface StoredPost extends PostDoc { rowId: number; created: number }
function toPost(r: Row): StoredPost {
  const links = json<{ label: string; url: string }[]>(r.links, []);
  return {
    rowId: r.id, kind: r.kind, id: r.slug, slug: r.slug, title: r.title, date: r.date, summary: r.summary,
    status: r.status, discipline: r.discipline, tags: json<string[]>(r.tags, []), cover: r.cover,
    video: r.video_url ?? "", links: Array.isArray(links) ? links : [], failures: toFailures(r.failures ?? "[]"),
    updated: r.updated ?? "", draft: r.draft === 1, body: r.body,
    words: countWords(r.body), edited: r.updated_at, created: r.created_at,
  };
}

/** What the admin API sends back: the post without internal row details. */
export function asDoc(p: StoredPost): PostDoc {
  const { rowId: _r, created: _c, ...doc } = p;
  void _r; void _c;
  return doc;
}

/* ---------- Public site (published only) ---------- */

export async function publishedPosts(kind?: Kind): Promise<StoredPost[]> {
  const d = await db();
  const list = await rows((sel) => kind
    ? d.prepare(`${sel} WHERE p.draft = 0 AND p.kind = ?1 ORDER BY p.date DESC, p.id DESC`).bind(kind)
    : d.prepare(`${sel} WHERE p.draft = 0 ORDER BY p.date DESC, p.id DESC`));
  return list.map(toPost);
}

export async function publishedPost(kind: Kind, slug: string): Promise<StoredPost | null> {
  const d = await db();
  const [r] = await rows((sel) => d.prepare(`${sel} WHERE p.draft = 0 AND p.kind = ?1 AND p.slug = ?2`).bind(kind, slug));
  return r ? toPost(r) : null;
}

/* ---------- Studio (drafts included) ---------- */

export async function allPosts(): Promise<PostMeta[]> {
  const d = await db();
  const results = await rows((sel) => d.prepare(`${sel} ORDER BY p.updated_at DESC`));
  return results.map((r) => { const { body: _b, rowId: _r, created: _c, ...meta } = toPost(r); void _b; void _r; void _c; return meta; });
}

export async function anyPost(kind: Kind, slug: string): Promise<StoredPost> {
  const d = await db();
  const [r] = await rows((sel) => d.prepare(`${sel} WHERE p.kind = ?1 AND p.slug = ?2`).bind(kind, slug));
  if (!r) throw new NotFound();
  return toPost(r);
}

async function slugTaken(kind: Kind, slug: string, exceptRowId = -1) {
  const r = await (await db()).prepare("SELECT 1 AS x FROM posts WHERE kind = ?1 AND slug = ?2 AND id <> ?3").bind(kind, slug, exceptRowId).first();
  return r !== null;
}
async function freeSlug(kind: Kind, base: string, exceptRowId = -1) {
  const root = slugify(base).slice(0, 110).replace(/-+$/, "") || "untitled";
  for (let n = 1; n < 500; n++) {
    const s = n === 1 ? root : `${root}-${n}`;
    if (!(await slugTaken(kind, s, exceptRowId))) return s;
  }
  throw new Error("Couldn't find a free address for this post.");
}

const today = () => new Date().toISOString().slice(0, 10);

export async function createPost(kind: Kind, title = ""): Promise<StoredPost> {
  const slug = await freeSlug(kind, title || "untitled");
  const now = Date.now();
  const status = kind === "projects" ? "building" : kind === "research" ? "question" : "";
  await (await db()).prepare(
    `INSERT INTO posts (kind, slug, title, date, status, draft, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?6)`,
  ).bind(kind, slug, title.trim() || "Untitled", today(), status, now).run();
  return anyPost(kind, slug);
}

/** The videos table rows for a post: the featured video first, then the ones linked in the body. */
function videoInserts(d: Awaited<ReturnType<typeof db>>, postId: number, featured: Video | null, body: string): D1Statement[] {
  const seen = new Set<string>();
  const list: { v: Video; featured: boolean }[] = [];
  const candidates: [Video | null, boolean][] = [[featured, true], ...videosIn(body).map((v): [Video, boolean] => [v, false])];
  for (const [v, f] of candidates) {
    if (!v || seen.has(`${v.platform}:${v.id}`)) continue;
    seen.add(`${v.platform}:${v.id}`);
    list.push({ v, featured: f });
  }
  const insert = `INSERT INTO videos (post_id, platform, video_id, format, url, featured, position) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`;
  return list.slice(0, 50).map(({ v, featured: f }, i) =>
    d.prepare(insert).bind(postId, v.platform, v.id, v.kind ?? "", v.url, f ? 1 : 0, i));
}

/**
 * Saves fields and body. If `slug` changed, the post moves to the new address (old links stop working).
 * The post row and its video rows are written in one D1 batch, which is a single transaction.
 */
export async function savePost(kind: Kind, slug: string, input: { fields: PostFields; body: string; slug?: string }): Promise<StoredPost> {
  const current = await anyPost(kind, slug);
  const d = await db();
  let nextSlug = current.slug;
  if (input.slug !== undefined && slugify(input.slug) !== current.slug) nextSlug = await freeSlug(kind, input.slug, current.rowId);
  const f = input.fields;
  const featured = f.video ? parseVideo(f.video) : null;
  await d.batch([
    d.prepare(
      `UPDATE posts SET slug = ?1, title = ?2, date = ?3, summary = ?4, status = ?5, discipline = ?6, tags = ?7,
        cover = ?8, links = ?9, body = ?10, draft = ?11, updated_at = ?12, failures = ?13, updated = ?14 WHERE id = ?15`,
    ).bind(
      nextSlug, f.title.trim() || "Untitled", f.date, f.summary.trim(), f.status, f.discipline, JSON.stringify(f.tags),
      f.cover.trim(), JSON.stringify(f.links), input.body.trim(), f.draft ? 1 : 0, Date.now(),
      JSON.stringify(f.failures), f.updated, current.rowId,
    ),
    d.prepare("DELETE FROM videos WHERE post_id = ?1").bind(current.rowId),
    ...videoInserts(d, current.rowId, featured, input.body),
  ]);
  return anyPost(kind, nextSlug);
}

export async function deletePost(kind: Kind, slug: string) {
  const res = await (await db()).prepare("DELETE FROM posts WHERE kind = ?1 AND slug = ?2").bind(kind, slug).run();
  if (!res.meta.changes) throw new NotFound();
}
