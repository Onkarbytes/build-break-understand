"use client";
import type { Kind, MediaItem, PostDoc, PostFields } from "@/lib/studio/model";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  if (res.status === 401) { window.location.assign("/studio/login"); throw new Error("Your Studio session ended. Sign in again."); }
  if (!res.ok) {
    const msg = await res.json().then((j: { error?: string }) => j.error).catch(() => null);
    throw new Error(msg ?? (res.status === 404 ? "The Studio only runs under npm run dev." : `Request failed (${res.status}).`));
  }
  return res.json() as Promise<T>;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  create: (kind: Kind, title?: string) => call<PostDoc>("/api/studio/posts", json("POST", { kind, title })),
  save: (kind: Kind, id: string, fields: PostFields, body: string, slug?: string) =>
    call<PostDoc>(`/api/studio/posts/${kind}/${id}`, json("PUT", { fields, body, slug })),
  remove: (kind: Kind, id: string) => call<{ ok: true }>(`/api/studio/posts/${kind}/${id}`, { method: "DELETE" }),
  media: () => call<MediaItem[]>("/api/studio/media"),
  upload: (file: File) => { const fd = new FormData(); fd.append("file", file); return call<MediaItem>("/api/studio/media", { method: "POST", body: fd }); },
  removeMedia: (name: string) => call<{ ok: true }>(`/api/studio/media?name=${encodeURIComponent(name)}`, { method: "DELETE" }),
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
export const fmtBytes = (b: number) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`;
