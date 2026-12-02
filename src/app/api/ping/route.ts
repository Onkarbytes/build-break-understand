/** The console's `ping`: a tiny, never-cached reply, so the round trip it measures is real. */
export const dynamic = "force-dynamic";

export function GET() {
  return new Response("pong", { headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
}
