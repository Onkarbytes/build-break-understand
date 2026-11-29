import type { Metadata } from "next";
import { Empty, EntryList } from "@/components/lab/Entries";
import ModuleHeader from "@/components/lab/ModuleHeader";
import { Trace } from "@/components/lab/Signatures";
import { getEntries } from "@/lib/content";

export const metadata: Metadata = { title: "Research · BBU", description: "Investigations and notes across AI, security and physics." };

export default function ResearchPage() {
  const entries = getEntries("research");
  return (
    <>
      <ModuleHeader slug="research" />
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
