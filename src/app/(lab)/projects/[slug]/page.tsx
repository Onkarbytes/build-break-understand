import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EntryArticle } from "@/components/lab/Entries";
import { getEntry } from "@/lib/content";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const e = await getEntry("projects", (await params).slug);
  return e ? { title: `${e.title} · Projects · BBU`, description: e.summary, openGraph: { title: e.title, description: e.summary, images: [e.cover || "/opengraph-image.png"] } } : {};
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const e = await getEntry("projects", (await params).slug);
  if (!e) notFound();
  return <EntryArticle e={e} back={{ href: "/projects", label: "Projects" }} />;
}
