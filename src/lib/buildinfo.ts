/**
 * The site's own recent history, baked in at build time by next.config.ts (git log of the commit being deployed).
 * Empty when the build had no git history to read; the console says so instead of inventing any.
 */
export interface Commit { h: string; d: string; s: string }

export function buildLog(): Commit[] {
  try {
    const v = JSON.parse(process.env.NEXT_PUBLIC_BUILD_LOG ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
