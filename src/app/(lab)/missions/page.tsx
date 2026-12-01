import type { Metadata } from "next";
import Link from "next/link";
import { MissionRows, OrbitBoard } from "@/components/lab/Missions";
import PageHeader from "@/components/lab/PageHeader";
import { buildLog } from "@/lib/buildinfo";
import { getAllListEntries } from "@/lib/content";
import { PHASES, missionsFrom } from "@/lib/missions";

export const metadata: Metadata = {
  title: "Mission board · BBU",
  description: "Every project and research thread, where it is on the build-break-understand cycle, and how recently it moved.",
  alternates: { types: { "application/rss+xml": [{ url: "/missions/feed.xml", title: "BBU mission board" }] } },
};

// Reads D1 on each request; "how long ago" is worked out per visit, so a quiet mission fades on its own.
export const dynamic = "force-dynamic";

export default async function MissionsPage() {
  const missions = missionsFrom(await getAllListEntries(), Date.now(), buildLog()[0]?.d ?? "");
  const live = missions.filter((m) => m.signal.tone === "live").length;
  return (
    <div className="missions">
      <PageHeader
        trail={[{ href: "/projects", label: "Module 02 · Projects" }, { label: "Mission board" }]}
        title="Mission board"
        aside={<Link href="/missions/feed.xml" className="ms-rss">RSS</Link>}
        lede={<p>Every project and research thread, where it sits on the cycle ({PHASES.map((p) => p.label).join(", ")}) and how recently it moved. Nothing here is updated by hand to look busy: a mission that goes quiet drifts out of signal on its own.</p>}
      />
      <OrbitBoard missions={missions} />
      <section className="lab-sec ms-sec" aria-labelledby="ms-h">
        <div className="ms-head" data-rv>
          <h2 id="ms-h">{missions.length} {missions.length === 1 ? "mission" : "missions"}, {live} live</h2>
          <p>Phases follow the lab&apos;s own rule: a mission is <b>Broke</b> while a failure logged on it is still open, and only <b>Understood</b> once it&apos;s shipped and explained.</p>
        </div>
        <MissionRows missions={missions} />
      </section>
    </div>
  );
}
