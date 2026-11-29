import { Suspense } from "react";
import PostsTable from "@/components/studio/PostsTable";
import { listPosts } from "@/lib/studio/store";

export default async function StudioPosts() {
  const posts = await listPosts();
  return <Suspense><PostsTable posts={posts} /></Suspense>;
}
