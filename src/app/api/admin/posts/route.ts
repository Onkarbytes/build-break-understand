import { allPosts, asDoc, createPost } from "@/lib/db/posts";
import { adminRoute, readJson } from "@/lib/studio/http";
import { createSchema } from "@/lib/studio/schema";

export const dynamic = "force-dynamic";

/** List every post, drafts included. */
export const GET = adminRoute(async () => allPosts());

/** Create a draft. Body: { kind, title? } */
export const POST = adminRoute(async (req) => {
  const { kind, title } = await readJson(req, createSchema);
  return asDoc(await createPost(kind, title));
});
