import Overview from "@/components/studio/Overview";
import { listPosts } from "@/lib/studio/store";

export default async function StudioHome() {
  return <Overview posts={await listPosts()} />;
}
