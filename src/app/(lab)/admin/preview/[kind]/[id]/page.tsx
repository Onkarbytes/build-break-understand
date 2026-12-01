import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { EntryArticle } from "@/components/lab/Entries";
import Locked from "@/components/studio/Locked";
import { getEntryForPreview } from "@/lib/content";
import { NotFound } from "@/lib/db/posts";
import { AccessDenied, requireAdmin } from "@/lib/studio/access";
import { KIND_LABEL } from "@/lib/studio/model";
import { paramsSchema } from "@/lib/studio/schema";

/**
 * Studio's live preview: the real post page, drafts included. It lives under /admin so the same Access
 * application covers it, and checks the Access JWT itself because it sits outside the Studio layout.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview · Studio · BBU", robots: { index: false, follow: false } };

export default async function Preview({ params }: { params: Promise<{ kind: string; id: string }> }) {
  try { await requireAdmin(await headers()); }
  catch (e) { if (e instanceof AccessDenied) return <Locked />; throw e; }
  const p = paramsSchema.safeParse(await params);
  if (!p.success) notFound();
  try {
    const e = await getEntryForPreview(p.data.kind, p.data.id);
    const label = KIND_LABEL[p.data.kind];
    return <EntryArticle e={e} back={{ href: label.path, label: label.many }} />;
  } catch (err) {
    if (err instanceof NotFound) notFound();
    throw err;
  }
}
