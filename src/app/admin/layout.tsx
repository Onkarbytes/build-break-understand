import type { Metadata } from "next";
import { headers } from "next/headers";
import Locked from "@/components/studio/Locked";
import { AccessDenied, requireAdmin } from "@/lib/studio/access";
import "./studio.css";

export const metadata: Metadata = { title: "Studio · BBU", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * BBU Studio. Cloudflare Access guards /admin/* at the edge; this layout checks the Access JWT again on every
 * page render (requireAdmin), and the API checks it on every call. Under `npm run dev` the check is bypassed.
 */
export default async function StudioRoot({ children }: { children: React.ReactNode }) {
  try { await requireAdmin(await headers()); }
  catch (e) {
    if (e instanceof AccessDenied) return <Locked />;
    throw e;
  }
  return children;
}
