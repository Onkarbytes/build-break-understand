import { z } from "zod";
import { parseVideo } from "@/lib/embeds";
import { DISCIPLINES, KINDS, STATUSES, type Kind } from "./model";
import { TIMESTAMP } from "@/lib/timestamps";

/**
 * Every payload the admin API accepts is parsed here first. Unknown keys are rejected (strictObject),
 * strings are length-capped, and URLs must use an allowed scheme. The D1 table CHECKs repeat the key rules
 * as a second line of defence.
 */
export const LIMITS = {
  title: 200, summary: 500, tag: 40, tags: 20, links: 20, label: 80, url: 2048, body: 200_000,
  failures: 30, what: 200, why: 600, fix: 600, area: 40,
} as const;

export const kindSchema = z.enum(KINDS as [Kind, ...Kind[]]);
export const slugSchema = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$/, "That address isn't valid.");
export const paramsSchema = z.strictObject({ kind: kindSchema, id: slugSchema });

const isRealDate = (d: string) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const httpUrl = z.string().trim().max(LIMITS.url).refine((u) => {
  try { const p = new URL(u); return (p.protocol === "https:" || p.protocol === "http:") && !p.username && !p.password; } catch { return false; }
}, "Links must start with https://");
/** Cover images: a file on this site (/posts/cover.jpg) or an https image. */
const imageSrc = z.string().trim().max(LIMITS.url).refine(
  (u) => u === "" || (/^\/(?!\/)[\w\-./%]*$/.test(u) && !u.includes("..")) || /^https:\/\/[^\s"'<>]+$/.test(u),
  "A cover must be a path on this site (/posts/...) or an https:// address.",
);

export const fieldsSchema = z.strictObject({
  title: z.string().trim().max(LIMITS.title),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a post date.").refine(isRealDate, "That date doesn't exist."),
  summary: z.string().trim().max(LIMITS.summary),
  status: z.string().max(32),
  discipline: z.union([z.literal(""), z.enum(DISCIPLINES as [string, ...string[]])]),
  tags: z.array(z.string().trim().min(1).max(LIMITS.tag)).max(LIMITS.tags)
    .transform((t) => [...new Set(t)]),
  cover: imageSrc,
  // Empty, or a link parseVideo understands (YouTube or Instagram). Saved in its canonical form.
  video: z.string().trim().max(LIMITS.url).refine((v) => v === "" || parseVideo(v) !== null, "The featured video must be a YouTube or Instagram link."),
  // Half-typed rows (no label or no address yet) are dropped rather than failing autosave.
  links: z.array(z.strictObject({ label: z.string().trim().max(LIMITS.label), url: z.string().trim().max(LIMITS.url) }))
    .max(LIMITS.links)
    .transform((ls) => ls.filter((l) => l.label && l.url))
    .pipe(z.array(z.strictObject({ label: z.string(), url: httpUrl }))),
  // Half-written failures (nothing in "what" yet) are dropped rather than failing autosave, like links.
  failures: z.array(z.strictObject({
    what: z.string().trim().max(LIMITS.what),
    why: z.string().trim().max(LIMITS.why),
    fix: z.string().trim().max(LIMITS.fix),
    status: z.enum(["fixed", "broke", "unsolved"]),
    area: z.string().trim().max(LIMITS.area),
    t: z.string().trim().max(9).refine((t) => t === "" || TIMESTAMP.test(t), "Video moments look like 1:42 or 1:02:03."),
  })).max(LIMITS.failures).transform((fs) => fs.filter((f) => f.what)),
  updated: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDate, "That date doesn't exist.")]),
  draft: z.boolean(),
});
export type ValidFields = z.infer<typeof fieldsSchema>;

/** Status has to be one this section uses. Checked with the kind from the URL. */
export function checkStatus(kind: Kind, status: string) {
  const allowed = STATUSES[kind]?.map((s) => s.value) ?? [];
  return status === "" || allowed.includes(status);
}

export const createSchema = z.strictObject({ kind: kindSchema, title: z.string().trim().max(LIMITS.title).optional() });
export const saveSchema = z.strictObject({
  fields: fieldsSchema,
  body: z.string().max(LIMITS.body, "That post is over 200,000 characters."),
  slug: z.string().max(200).optional(),
});
