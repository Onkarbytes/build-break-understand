import { deletePost, getPost, savePost } from "@/lib/studio/store";
import { route } from "@/lib/studio/http";
import type { Kind, PostFields } from "@/lib/studio/model";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ kind: string; id: string }> };

export const GET = route(async (_req: Request, { params }: Ctx) => {
  const { kind, id } = await params;
  return getPost(kind as Kind, id);
});
export const PUT = route(async (req: Request, { params }: Ctx) => {
  const { kind, id } = await params;
  const input = (await req.json()) as { fields: PostFields; body: string; slug?: string };
  return savePost(kind as Kind, id, input);
});
export const DELETE = route(async (_req: Request, { params }: Ctx) => {
  const { kind, id } = await params;
  await deletePost(kind as Kind, id);
  return { ok: true };
});
