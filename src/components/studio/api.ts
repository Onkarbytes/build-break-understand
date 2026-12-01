"use client";
import type { Kind, PostDoc, PostFields } from "@/lib/studio/model";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try { res = await fetch(url, { cache: "no-store", credentials: "same-origin", redirect: "manual", ...init }); }
  catch { throw new Error("Couldn't reach Studio. Check your connection, or reload the page."); }
  // The Cloudflare Access session expired (Access answers with a redirect to its sign-in page): reload so Access can sign you in again.
  if (res.status === 401 || res.type === "opaqueredirect") {
    window.location.reload();
    throw new Error("Your admin session ended. Sign in again.");
  }
  if (!res.ok) {
    const msg = await res.json().then((j: { error?: string }) => j.error).catch(() => null);
    throw new Error(msg ?? `Request failed (${res.status}).`);
  }
  return res.json() as Promise<T>;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const at = (kind: Kind, id: string) => `/api/admin/posts/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`;

export const api = {
  create: (kind: Kind, title?: string) => call<PostDoc>("/api/admin/posts", json("POST", { kind, title })),
  save: (kind: Kind, id: string, fields: PostFields, body: string, slug?: string) => call<PostDoc>(at(kind, id), json("PUT", { fields, body, slug })),
  remove: (kind: Kind, id: string) => call<{ ok: true }>(at(kind, id), { method: "DELETE" }),
};

export function ago(ms: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24); if (d < 7) return d === 1 ? "yesterday" : `${d} days ago`;
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
export const fmtDay = (d: string) => d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "No date";
