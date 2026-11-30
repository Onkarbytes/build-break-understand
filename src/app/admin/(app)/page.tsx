import Overview from "@/components/studio/Overview";
import { allPosts } from "@/lib/db/posts";

export default async function StudioHome() {
  return <Overview posts={await allPosts()} />;
}
