import { notFound } from "next/navigation";
import { Suspense } from "react";
import Editor from "@/components/studio/Editor";
import { anyPost, asDoc, NotFound } from "@/lib/db/posts";
import { paramsSchema } from "@/lib/studio/schema";

export default async function EditPost({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const p = paramsSchema.safeParse(await params);
  if (!p.success) notFound();
  try {
    const doc = asDoc(await anyPost(p.data.kind, p.data.id));
    return <Suspense><Editor key={`${doc.kind}/${doc.id}`} doc={doc} /></Suspense>;
  } catch (e) {
    if (e instanceof NotFound) notFound();
    throw e;
  }
}
