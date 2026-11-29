import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Shell from "@/components/studio/Shell";
import { COOKIE, validSession } from "@/lib/studio/auth";

export const dynamic = "force-dynamic";

/** Every Studio screen needs a signed-in session. The API checks it again on every call. */
export default async function StudioApp({ children }: { children: React.ReactNode }) {
  if (!validSession((await cookies()).get(COOKIE)?.value)) redirect("/studio/login");
  return <Shell>{children}</Shell>;
}
