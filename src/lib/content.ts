import "server-only";
import { cache } from "react";
import { anyPost, publishedPost, publishedPosts, type StoredPost } from "./db/posts";
import { parseVideo, type Video } from "./embeds";
import { renderMarkdown, wordCount } from "./render";
import type { Failure, Kind } from "./studio/model";
import { slugSchema } from "./studio/schema";
import { marksIn, toSeconds, type Mark } from "./timestamps";

/**
 * Posts for the public pages, read from D1 on each request (write them in BBU Studio at /admin).
 * Only published posts are returned here; drafts are visible only in the Studio preview at /admin/preview.
 * Post HTML is sanitised in render.ts before it reaches the page.
 */
export type { Failure, Kind, Mark };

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
  /** Cover image path (e.g. /posts/cover.jpg) or https URL, used at the top of the post and in link previews. */
  cover: string;
  /** Featured video, if any. */
  video: Video | null;
  /** Every YouTube/Instagram video in the entry (featured first), for the "discuss" links. */
  videos: Video[];
  draft: boolean;
  /** What broke (feeds /failures). */
  failures: Failure[];
  /** Last meaningful update (YYYY-MM-DD): the `updated` field, or the post date when that's empty. */
  updated: string;
  /** The video log: lines of the body that start with a timestamp (only for posts with a video). */
  marks: Mark[];
  /** The featured video's click-to-load placeholder (HTML), shown above the body unless the recorder shows it. */
  lead: string;
  /** Sanitised HTML. */
  html: string;
  readingMinutes: number;
}

function toEntry(p: StoredPost): Entry {
  const video = p.video ? parseVideo(p.video) : null;
  const { lead, html, videos, marks } = renderMarkdown(p.body, video);
  return {
    kind: p.kind, slug: p.slug, title: p.title, date: p.date, summary: p.summary, tags: p.tags,
    status: p.status, discipline: p.discipline, links: p.links, cover: p.cover, video, videos,
    draft: p.draft, failures: p.failures, updated: p.updated || p.date, marks,
    lead, html, readingMinutes: Math.max(1, Math.round(wordCount(p.body) / 220)),
  };
}

/** List pages only need the fields; rendering every body there would be wasted work. */
function toListEntry(p: StoredPost): Entry {
  return {
    ...toEntry({ ...p, body: "" }),
    marks: parseVideo(p.video)?.platform === "youtube" ? marksIn(p.body) : [],
    readingMinutes: Math.max(1, Math.round(wordCount(p.body) / 220)),
  };
}

// cache(): generateMetadata and the page share one query per request.
export const getEntries = cache(async (kind: Kind) => (await publishedPosts(kind)).map(toListEntry));
export const getEntry = cache(async (kind: Kind, slug: string) => {
  if (!slugSchema.safeParse(slug).success) return null; // never a valid address, so skip the query
  const p = await publishedPost(kind, slug);
  return p ? toEntry(p) : null;
});
export const getAllEntries = async () => (await publishedPosts()).map(toEntry);
/** Every published post of every kind, without rendering bodies (ledger, board, video index). */
export const getAllListEntries = cache(async () => (await publishedPosts()).map(toListEntry));
/** Studio preview: any post, drafts included. Only call this behind requireAdmin(). */
export const getEntryForPreview = async (kind: Kind, slug: string) => toEntry(await anyPost(kind, slug));

export const fmtDate = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** One row of the failure ledger: a failure plus the post it was logged in. */
export interface LedgerItem {
  /** F-001 is the oldest failure on record. */
  id: string;
  what: string; why: string; fix: string; status: Failure["status"]; area: string;
  /** Seconds into the post's video, or -1. */
  t: number;
  post: { title: string; href: string; date: string; when: string; kind: Kind };
}

/**
 * Every failure in every published post, newest post first. Numbered oldest first, so numbers don't move when new
 * ones arrive. Pass the list entries when you already have them (one query instead of two).
 */
export async function getLedger(list?: Entry[]): Promise<LedgerItem[]> {
  // the query returns newest first (date, then insert order); reversed, it's the order things happened in
  const entries = [...(list ?? (await getAllListEntries()))].reverse();
  const items: LedgerItem[] = [];
  for (const e of entries) {
    for (const f of e.failures) {
      const t = f.t && e.video?.platform === "youtube" ? toSeconds(f.t) : NaN;
      items.push({
        id: `F-${String(items.length + 1).padStart(3, "0")}`, what: f.what, why: f.why, fix: f.fix, status: f.status, area: f.area.trim(),
        t: Number.isNaN(t) ? -1 : t,
        post: { title: e.title, href: `/${e.kind}/${e.slug}`, date: e.date, when: fmtDate(e.date), kind: e.kind },
      });
    }
  }
  return items.reverse();
}
