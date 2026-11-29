import { COOKIE, sameOrigin, validSession } from "./auth";
import { StudioError, studioEnabled } from "./store";

const cookieFrom = (req: Request) =>
  req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

/**
 * Wraps a Studio API handler: 404 outside dev, 401 without a valid session, 403 for cross-site writes,
 * and JSON errors with a readable message.
 */
export function route<A extends [Request, ...unknown[]]>(fn: (...args: A) => Promise<unknown>, opts: { auth?: boolean } = {}) {
  return async (...args: A) => {
    if (!studioEnabled()) return new Response("Not found", { status: 404 });
    const req = args[0];
    if (!sameOrigin(req)) return Response.json({ error: "Blocked: this request didn't come from the Studio." }, { status: 403 });
    if (opts.auth !== false && !validSession(cookieFrom(req))) {
      return Response.json({ error: "Your Studio session ended. Sign in again." }, { status: 401 });
    }
    try {
      const out = await fn(...args);
      return out instanceof Response ? out : Response.json(out ?? { ok: true });
    } catch (err) {
      const status = err instanceof StudioError ? err.status : 500;
      const message = err instanceof StudioError ? err.message : "Something went wrong on the dev server. Check the terminal running npm run dev.";
      if (status === 500) console.error("[studio]", err);
      return Response.json({ error: message }, { status });
    }
  };
}
