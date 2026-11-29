import { MediaLibrary } from "@/components/studio/Media";
import { listMedia } from "@/lib/studio/store";

export default async function StudioMedia() {
  return <MediaLibrary items={await listMedia()} />;
}
