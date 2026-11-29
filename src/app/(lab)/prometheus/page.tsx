import type { Metadata } from "next";
import Link from "next/link";
import ModuleHeader from "@/components/lab/ModuleHeader";
import { Core } from "@/components/lab/Signatures";

export const metadata: Metadata = { title: "Prometheus · BBU", description: "A computational science and simulation project. Not started yet." };

const BOARD = [
  ["Status", "Not started"],
  ["Discipline", "Computational science & simulation"],
  ["Start date", "Not set"],
  ["First sign of life", "An entry in the Journal"],
];

export default function PrometheusPage() {
  return (
    <>
      <ModuleHeader slug="prometheus" lede="Named for the one who stole fire. The power core of the probe, and the first big project: computational science and simulation. It hasn't started, so there is nothing to show yet, on purpose." />
      <section className="lab-sec prom">
        <Core />
        <dl className="board" data-rv>
          {BOARD.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </section>
      <section className="lab-sec">
        <p className="bigline" data-rv>When it starts, it starts in the open. <Link href="/journal">Follow the Journal&nbsp;→</Link></p>
      </section>
    </>
  );
}
