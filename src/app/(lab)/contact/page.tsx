import type { Metadata } from "next";
import ModuleHeader from "@/components/lab/ModuleHeader";
import { Uplink } from "@/components/lab/Signatures";

export const metadata: Metadata = { title: "Contact · BBU", description: "Challenge the work, share what you know, or propose a collaboration." };

/* Only channels that exist. Add more here as they're confirmed. */
const CHANNELS = [
  { label: "GitHub", detail: "Code, issues and the source of this site", href: "https://github.com/Onkarbytes" },
];

export default function ContactPage() {
  return (
    <>
      <ModuleHeader slug="contact" title="Say hello" lede="The high-gain antenna is the link home. Point it somewhere: challenge the work, share what you know, or propose something to build together." />
      <section className="lab-sec">
        <Uplink channels={CHANNELS} />
      </section>
    </>
  );
}
