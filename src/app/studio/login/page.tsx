import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Login from "@/components/studio/Login";
import { COOKIE, MIN_PASSWORD, passwordState, validSession } from "@/lib/studio/auth";

export default async function StudioLogin() {
  if (validSession((await cookies()).get(COOKIE)?.value)) redirect("/studio");
  return <Login state={passwordState()} min={MIN_PASSWORD} />;
}
