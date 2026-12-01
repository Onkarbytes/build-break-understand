import type { Metadata } from "next";
import Link from "next/link";
import Ledger from "@/components/lab/Ledger";
import PageHeader from "@/components/lab/PageHeader";
import { getLedger } from "@/lib/content";

export const metadata: Metadata = {
  title: "Failure ledger · BBU",
  description: "Everything that broke while building BBU, why it broke, and what changed. Fixed failures stay on the record.",
};

// Reads D1 on each request, like the Journal.
export const dynamic = "force-dynamic";

export default async function FailuresPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [items, sp] = await Promise.all([getLedger(), searchParams]);
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 40) : "");
  const open = items.filter((i) => i.status !== "fixed").length;
  return (
    <>
      <PageHeader
        trail={[{ href: "/journal", label: "Module 04 · Journal" }, { label: "Failure ledger" }]}
        title="Failure ledger"
        lede={<p>Everything that broke while building BBU, why it broke, and what changed. Each one comes from a post that describes it in full. Fixed failures stay on the record.</p>}
        aside={<span className="modhead-count">{open ? `${open} open` : "None open"}</span>}
      />
      {items.length ? (
        <section className="lab-sec ledger">
          <Ledger items={items} initial={{ status: one(sp.status), area: one(sp.area) }} />
        </section>
      ) : (
        <section className="lab-sec">
          <div className="empty" data-rv>
            <span className="empty-count">000</span>
            <div>
              <h2>Nothing has broken on the record yet.</h2>
              <div className="empty-body"><p>Failures are logged in the posts that describe them. The first one lands here the day it&apos;s written up. <Link href="/journal">Read the Journal</Link>.</p></div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
