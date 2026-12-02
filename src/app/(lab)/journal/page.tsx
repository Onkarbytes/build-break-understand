import type { Metadata } from "next";
import Link from "next/link";
import { EntryList } from "@/components/lab/Entries";
import ModuleHeader from "@/components/lab/ModuleHeader";
import { SolarCalendar } from "@/components/lab/Signatures";
import { getEntries } from "@/lib/content";

export const metadata: Metadata = { title: "Journal · BBU", description: "The running build log, including what broke." };

// Reads D1 on each request, so a post published in Studio shows up straight away.
export const dynamic = "force-dynamic";

export default async function JournalPage() {
  const entries = await getEntries("journal");
  const first = entries.length ? entries[entries.length - 1].date : new Date().toISOString().slice(0, 10);
  return (
    <>
      <ModuleHeader slug="journal" lede="Power collected a little every day. Each lit cell is a day with an entry; the dark ones are days the panels were in shadow.">
        <div className="board-links">
          <Link href="/failures" className="board-link">Failure ledger: everything that broke, and the fix</Link>
          <Link href="/videos" className="board-link">Video logs</Link>
        </div>
      </ModuleHeader>
      <section className="lab-sec">
        <div className="sec-head" data-rv><span className="eyebrow">Power collected</span><h2>{entries.length} {entries.length === 1 ? "entry" : "entries"} so far.</h2></div>
        <SolarCalendar entries={entries.map((e) => ({ date: e.date, title: e.title, slug: e.slug }))} start={first} />
      </section>
      <section className="lab-sec">
        <div className="sec-head" data-rv><span className="eyebrow">Log</span><h2>Latest first.</h2></div>
        <EntryList entries={entries} kind="journal" />
      </section>
    </>
  );
}
