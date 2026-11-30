import "server-only";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { serverEnv } from "@/lib/db/client";

/**
 * Defence in depth behind Cloudflare Access.
 *
 * Access sits in front of /admin/* and /api/admin/* at the edge. Every admin page and every admin API handler
 * ALSO verifies the signed JWT that Access adds as the Cf-Access-Jwt-Assertion header, so writes stay locked
 * even if an Access rule is removed, a path is mistyped, or the Worker is reached some other way.
 *
 * Checks: RS256 signature against your team's published keys (fetched from the configured team domain only,
 * never from the token), exact issuer, your application's AUD tag, expiry/not-before, and the email
 * being on ADMIN_EMAILS. Missing configuration fails closed.
 *
 * Local bypass: only when NODE_ENV is exactly "development" (`next dev`). Next.js replaces NODE_ENV at build
 * time, so a production build doesn't contain the bypass at all.
 */
export type Admin = { email: string; dev: boolean };
export class AccessDenied extends Error {}

const DEV = process.env.NODE_ENV === "development";

let jwks: { domain: string; get: ReturnType<typeof createRemoteJWKSet> } | null = null;
function keysFor(domain: string) {
  if (!jwks || jwks.domain !== domain) {
    jwks = { domain, get: createRemoteJWKSet(new URL(`${domain}/cdn-cgi/access/certs`), { cooldownDuration: 30_000, cacheMaxAge: 600_000, timeoutDuration: 5_000 }) };
  }
  return jwks.get;
}

async function config() {
  const raw = (await serverEnv("CF_ACCESS_TEAM_DOMAIN")).trim().replace(/\/+$/, "");
  const domain = raw && !/^https:\/\//.test(raw) ? `https://${raw}` : raw;
  const aud = (await serverEnv("CF_ACCESS_AUD")).trim();
  const emails = (await serverEnv("ADMIN_EMAILS")).split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  const ok = /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(domain) && /^[a-f0-9]{64}$/.test(aud) && emails.length > 0;
  return ok ? { domain, aud, emails } : null;
}

/** Verifies the Access JWT on a request (or the headers of a page render). Throws AccessDenied if it isn't valid. */
export async function requireAdmin(headers: Headers): Promise<Admin> {
  if (DEV) return { email: "dev@localhost", dev: true };
  const token = headers.get("cf-access-jwt-assertion");
  if (!token) throw new AccessDenied("Missing Cloudflare Access token.");
  const cfg = await config();
  if (!cfg) {
    console.error("[access] CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD or ADMIN_EMAILS is missing or malformed. Admin is locked.");
    throw new AccessDenied("Admin isn't configured.");
  }
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(token, keysFor(cfg.domain), {
      issuer: cfg.domain, audience: cfg.aud, algorithms: ["RS256"], clockTolerance: 30, requiredClaims: ["exp", "iat", "sub"],
    }));
  } catch {
    throw new AccessDenied("Invalid Cloudflare Access token.");
  }
  const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
  if (!email || !cfg.emails.includes(email)) throw new AccessDenied("This account isn't an admin.");
  return { email, dev: false };
}
