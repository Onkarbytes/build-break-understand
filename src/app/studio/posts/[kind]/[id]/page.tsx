import { notFound } from "next/navigation";
import { Suspense } from "react";
import Editor from "@/components/studio/Editor";
import { KINDS, type Kind } from "@/lib/studio/model";
import { getPost, StudioError } from "@/lib/studio/store";

export default async function EditPost({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!(KINDS as string[]).includes(kind)) notFound();
  try {
    const doc = await getPost(kind as Kind, id);
    return <Suspense><Editor key={`${doc.kind}/${doc.id}`} doc={doc} /></Suspense>;
  } catch (e) {
    if (e instanceof StudioError) notFound();
    throw e;
  }
}
