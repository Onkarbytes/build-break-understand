import type { Metadata } from "next";
import Link from "next/link";
import { Empty, EntryList } from "@/components/lab/Entries";
import ModuleHeader from "@/components/lab/ModuleHeader";
import { Trace } from "@/components/lab/Signatures";
import { getEntries } from "@/lib/content";

export const metadata: Metadata = { title: "Research · BBU", description: "Investigations and notes across AI, security and physics." };

// Reads D1 on each request, so a post published in Studio shows up straight away.
export const dynamic = "force-dynamic";

export default async function ResearchPage() {
  const entries = await getEntries("research");
  return (
    <>
      <ModuleHeader slug="research">
        <Link href="/missions" className="board-link">Mission board: what&apos;s moving, and how recently</Link>
      </ModuleHeader>
      <Trace />
      <section className="lab-sec">
        <div className="legend" data-rv>
          <span><i className="st st-open" />Open question</span><span><i className="st st-inv" />Investigating</span><span><i className="st st-done" />Concluded</span>
        </div>
        {entries.length ? <EntryList entries={entries} kind="research" /> : (
          <Empty title="Instruments calibrating.">
            <p>No research notes are published yet. Each note will state the question, the method and what was observed, including when the answer is &quot;don&apos;t know yet&quot;.</p>
          </Empty>
        )}
      </section>
    </>
  );
}
