import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Shell from "@/components/studio/Shell";
import { studioEnabled } from "@/lib/studio/store";
import "./studio.css";

export const metadata: Metadata = { title: "Studio · BBU", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** BBU Studio: writes posts as Markdown files. Only exists under `npm run dev`. */
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  if (!studioEnabled()) notFound();
  return <Shell>{children}</Shell>;
}
