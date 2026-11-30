import Shell from "@/components/studio/Shell";

export const dynamic = "force-dynamic";

export default function StudioApp({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>;
}
