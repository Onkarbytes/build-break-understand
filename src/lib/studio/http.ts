import "server-only";
import { z } from "zod";
import { NotFound } from "@/lib/db/posts";
import { AccessDenied, requireAdmin, type Admin } from "./access";

/** A readable failure the Studio shows as a toast. */
export class StudioError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/**
 * Rejects cross-site writes: the browser's Origin must match the host it's talking to. Access's own cookie
 * already blocks most CSRF, this is a second, independent check.
 */
export function sameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin");
  if (!origin) return site === "same-origin";
  try { return new URL(origin).host === (req.headers.get("host") ?? new URL(req.url).host); } catch { return false; }
}

const MAX_JSON = 512 * 1024;
/** Reads and validates a JSON body: size-capped, must be application/json, must match the schema. */
export async function readJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) throw new StudioError(415, "Send JSON.");
  const text = await req.text();
  if (text.length > MAX_JSON) throw new StudioError(413, "That request is too large.");
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new StudioError(400, "That request wasn't valid JSON."); }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new StudioError(400, parsed.error.issues[0]?.message ?? "That request wasn't valid.");
  return parsed.data;
}

export function parseOr400<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new StudioError(400, parsed.error.issues[0]?.message ?? "Invalid request.");
  return parsed.data;
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

/**
 * Wraps every /api/admin handler: Access JWT check first (401), then the same-origin check for writes (403),
 * then the handler. Errors come back as JSON with a readable message and no stack traces.
 */
export function adminRoute<C>(fn: (req: Request, ctx: C, admin: Admin) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    let admin: Admin;
    try { admin = await requireAdmin(req.headers); }
    catch (e) {
      if (!(e instanceof AccessDenied)) console.error("[admin] access check failed", e);
      return json({ error: "Your admin session isn't valid. Reload the page to sign in again." }, 401);
    }
    if (!sameOrigin(req)) return json({ error: "Blocked: this request didn't come from the Studio." }, 403);
    try {
      const out = await fn(req, ctx, admin);
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (err) {
      if (err instanceof StudioError) return json({ error: err.message }, err.status);
      if (err instanceof NotFound) return json({ error: err.message }, 404);
      console.error("[admin]", err);
      return json({ error: "Something went wrong saving to the database. Try again in a moment." }, 500);
    }
  };
}
