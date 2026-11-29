import type { Metadata } from "next";
import { EntryList } from "@/components/lab/Entries";
import ModuleHeader from "@/components/lab/ModuleHeader";
import { SolarCalendar } from "@/components/lab/Signatures";
import { getEntries } from "@/lib/content";

export const metadata: Metadata = { title: "Journal · BBU", description: "The running build log, including what broke." };

export default function JournalPage() {
  const entries = getEntries("journal");
  const first = entries.length ? entries[entries.length - 1].date : new Date().toISOString().slice(0, 10);
  return (
    <>
      <ModuleHeader slug="journal" lede="Power collected a little every day. Each lit cell is a day with an entry; the dark ones are days the panels were in shadow." />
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
