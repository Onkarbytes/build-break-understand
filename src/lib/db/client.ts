import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * The few D1 methods BBU uses, typed locally so the app doesn't pull Cloudflare's global runtime types
 * (they clash with the DOM types the 3D site needs).
 * Every query goes through prepare(sql).bind(...values): values are never spliced into SQL text.
 */
export interface D1Result<T> { results: T[]; success: boolean; meta: { changes?: number; last_row_id?: number } }
export interface D1Statement {
  bind(...values: (string | number | null)[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
}
export interface D1 {
  prepare(sql: string): D1Statement;
  /** Runs the statements in one transaction: all of them apply, or none. */
  batch(statements: D1Statement[]): Promise<D1Result<unknown>[]>;
}

/**
 * The D1 binding named DB in wrangler.jsonc. Under `next dev` this is a local SQLite file in .wrangler/state
 * (set up by initOpenNextCloudflareForDev in next.config.ts); on Cloudflare it's the real database.
 * This is the only file that knows how bindings are reached, so switching adapters (e.g. to vinext) is a one-file change.
 */
export async function db(): Promise<D1> {
  const { env } = await getCloudflareContext({ async: true });
  const binding = (env as unknown as { DB?: D1 }).DB;
  if (!binding) throw new Error("D1 binding DB is missing. Check d1_databases in wrangler.jsonc.");
  return binding;
}

/** Worker vars and secrets (wrangler secret put), with process.env as the fallback for `next dev`. */
export async function serverEnv(name: string): Promise<string> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const v = (env as unknown as Record<string, unknown>)[name];
    if (typeof v === "string" && v) return v;
  } catch { /* not running on Cloudflare */ }
  return process.env[name] ?? "";
}
