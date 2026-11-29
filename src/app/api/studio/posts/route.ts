import { createPost, listPosts } from "@/lib/studio/store";
import { route } from "@/lib/studio/http";
import type { Kind } from "@/lib/studio/model";

export const dynamic = "force-dynamic";
export const GET = route(async (_req: Request) => listPosts());
export const POST = route(async (req: Request) => {
  const { kind, title } = (await req.json()) as { kind: Kind; title?: string };
  return createPost(kind, title);
});
