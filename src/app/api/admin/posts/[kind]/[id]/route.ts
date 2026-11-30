import { anyPost, asDoc, deletePost, savePost } from "@/lib/db/posts";
import { adminRoute, parseOr400, readJson, StudioError } from "@/lib/studio/http";
import { checkStatus, paramsSchema, saveSchema } from "@/lib/studio/schema";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ kind: string; id: string }> };

export const GET = adminRoute(async (_req, { params }: Ctx) => {
  const { kind, id } = parseOr400(paramsSchema, await params);
  return asDoc(await anyPost(kind, id));
});

/** Save. Body: { fields, body, slug? } (see saveSchema). */
export const PUT = adminRoute(async (req, { params }: Ctx) => {
  const { kind, id } = parseOr400(paramsSchema, await params);
  const input = await readJson(req, saveSchema);
  if (!checkStatus(kind, input.fields.status)) throw new StudioError(400, "That status doesn't fit this section.");
  return asDoc(await savePost(kind, id, input));
});

export const DELETE = adminRoute(async (_req, { params }: Ctx) => {
  const { kind, id } = parseOr400(paramsSchema, await params);
  await deletePost(kind, id);
  return { ok: true };
});
