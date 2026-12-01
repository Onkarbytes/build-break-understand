import type { Metadata } from "next";
import Link from "next/link";
import { Empty, EntryList } from "@/components/lab/Entries";
import ModuleHeader from "@/components/lab/ModuleHeader";
import { TestStand } from "@/components/lab/Signatures";
import { getEntries } from "@/lib/content";

export const metadata: Metadata = { title: "Projects · BBU", description: "Things built end to end, with the source to inspect." };

// Reads D1 on each request, so a post published in Studio shows up straight away.
export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const entries = await getEntries("projects");
  const counts = ["building", "shipped", "paused"].map((s) => ({ s, n: entries.filter((e) => e.status === s).length }));
  return (
    <>
      <ModuleHeader slug="projects">
        <Link href="/missions" className="board-link">Mission board: what&apos;s moving, and how recently</Link>
        {/* status counts only mean something once there's a project to count */}
        {entries.length > 0 && (
          <div className="filters" data-rv aria-label="Project counts">
            <span className="pill on">All<sup>{entries.length}</sup></span>
            {counts.map((c) => <span key={c.s} className="pill">{c.s[0].toUpperCase() + c.s.slice(1)}<sup>{c.n}</sup></span>)}
          </div>
        )}
      </ModuleHeader>
      <section className="lab-sec">
        {entries.length ? <EntryList entries={entries} kind="projects" /> : (
          <>
            <Empty title="Engine on the test stand.">
              <p>No projects are published yet. Each one goes up when it's built end to end, with source you can read. Until then, the engine is on the stand: give it a burn.</p>
            </Empty>
            <TestStand />
          </>
        )}
      </section>
    </>
  );
}
