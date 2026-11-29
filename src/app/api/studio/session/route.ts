import { checkPassword, clearFailures, clientOf, COOKIE, cookieOptions, lockedFor, makeSession, passwordState, recordFailure } from "@/lib/studio/auth";
import { route } from "@/lib/studio/http";

export const dynamic = "force-dynamic";
const secure = (req: Request) => new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";

/** Sign in. */
export const POST = route(async (req: Request) => {
  if (passwordState() !== "ok") return Response.json({ error: "Studio has no password yet. Set STUDIO_PASSWORD in .env.local and restart npm run dev." }, { status: 503 });
  const client = clientOf(req);
  const wait = lockedFor(client);
  if (wait) return Response.json({ error: `Too many wrong passwords. Try again in ${Math.ceil(wait / 60)} min.` }, { status: 429 });
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (typeof password !== "string" || !checkPassword(password)) {
    recordFailure(client);
    await new Promise((r) => setTimeout(r, 600));
    return Response.json({ error: "That password isn't right." }, { status: 401 });
  }
  clearFailures(client);
  const res = Response.json({ ok: true });
  const o = cookieOptions(secure(req));
  res.headers.append("Set-Cookie", `${COOKIE}=${makeSession()}; Path=${o.path}; Max-Age=${o.maxAge}; HttpOnly; SameSite=Strict${o.secure ? "; Secure" : ""}`);
  return res;
}, { auth: false });

/** Sign out. */
export const DELETE = route(async (req: Request) => {
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure(req) ? "; Secure" : ""}`);
  return res;
}, { auth: false });
