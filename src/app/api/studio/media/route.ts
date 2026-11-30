import { deleteMedia, listMedia, saveMedia, StudioError } from "@/lib/studio/store";
import { route } from "@/lib/studio/http";

export const dynamic = "force-dynamic";
export const GET = route(async (_req: Request) => listMedia());
export const POST = route(async (req: Request) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new StudioError(400, "No file was sent.");
  return saveMedia(file);
});
export const DELETE = route(async (req: Request) => {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  await deleteMedia(name);
  return { ok: true };
});
