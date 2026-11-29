import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { studioEnabled } from "@/lib/studio/store";
import "./studio.css";

export const metadata: Metadata = { title: "Studio · BBU", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** BBU Studio only exists under `npm run dev`. Production builds 404 every /studio page and /api/studio call. */
export default function StudioRoot({ children }: { children: React.ReactNode }) {
  if (!studioEnabled()) notFound();
  return children;
}
