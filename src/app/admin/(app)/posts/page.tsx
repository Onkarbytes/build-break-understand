import { Suspense } from "react";
import PostsTable from "@/components/studio/PostsTable";
import { allPosts } from "@/lib/db/posts";

export default async function StudioPosts() {
  const posts = await allPosts();
  return <Suspense><PostsTable posts={posts} /></Suspense>;
}
