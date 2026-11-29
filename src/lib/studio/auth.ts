import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Studio sign-in. One password from STUDIO_PASSWORD (in .env.local, which git ignores).
 * A successful sign-in sets an HttpOnly, SameSite=Strict cookie holding an expiry and its HMAC.
 * Changing the password (or STUDIO_SECRET) signs every session out.
 */
export const COOKIE = "bbu_studio";
export const SESSION_DAYS = 14;
const MIN_LENGTH = 10;

const password = () => process.env.STUDIO_PASSWORD ?? "";
export const passwordState = (): "missing" | "weak" | "ok" =>
  !password() ? "missing" : password().length < MIN_LENGTH ? "weak" : "ok";
export const MIN_PASSWORD = MIN_LENGTH;

const key = () => process.env.STUDIO_SECRET || createHash("sha256").update(`bbu-studio:${password()}`).digest("hex");
const sign = (v: string) => createHmac("sha256", key()).update(v).digest("base64url");
const same = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
};

export function makeSession() {
  const exp = String(Date.now() + SESSION_DAYS * 864e5);
  return `${exp}.${sign(exp)}`;
}

export function validSession(token: string | undefined | null) {
  if (passwordState() !== "ok" || !token) return false;
  const [exp, mac] = token.split(".");
  if (!exp || !mac || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  return same(mac, sign(exp));
}

export const checkPassword = (input: string) => passwordState() === "ok" && same(input, password());

/* Wrong attempts: 5 per client, then a 5-minute lockout. In memory, so a dev-server restart clears it. */
const attempts = new Map<string, { n: number; until: number }>();
export function lockedFor(client: string) {
  const a = attempts.get(client);
  return a && a.until > Date.now() ? Math.ceil((a.until - Date.now()) / 1000) : 0;
}
export function recordFailure(client: string) {
  const a = attempts.get(client) ?? { n: 0, until: 0 };
  a.n += 1;
  if (a.n >= 5) { a.until = Date.now() + 5 * 60_000; a.n = 0; }
  attempts.set(client, a);
}
export const clearFailures = (client: string) => attempts.delete(client);

export const cookieOptions = (secure: boolean) => ({
  httpOnly: true, sameSite: "strict" as const, path: "/", secure, maxAge: SESSION_DAYS * 86400,
});

/** Rejects cross-site writes: the browser's Origin must match the host it's talking to. */
export function sameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  if (!origin) return site === "same-origin";
  try { return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host")); } catch { return false; }
}

export const clientOf = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
