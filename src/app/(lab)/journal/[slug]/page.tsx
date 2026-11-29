import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EntryArticle } from "@/components/lab/Entries";
import { getEntries, getEntry } from "@/lib/content";

export const dynamicParams = false;
export function generateStaticParams() {
  const all = getEntries("journal").map((e) => ({ slug: e.slug }));
  return all.length ? all : [{ slug: "_none" }];
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const e = getEntry("journal", (await params).slug);
  return e ? { title: `${e.title} · Journal · BBU`, description: e.summary, openGraph: { title: e.title, description: e.summary, images: [e.cover || "/opengraph-image"] } } : {};
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const e = getEntry("journal", (await params).slug);
  if (!e) notFound();
  return <EntryArticle e={e} back={{ href: "/journal", label: "Journal" }} />;
}
