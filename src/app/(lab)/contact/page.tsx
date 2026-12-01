import type { Metadata } from "next";
import ModuleHeader from "@/components/lab/ModuleHeader";
import { Uplink } from "@/components/lab/Signatures";
import { SOCIALS } from "@/lib/socials";

export const metadata: Metadata = { title: "Contact · BBU", description: "Challenge the work, share what you know, or propose a collaboration." };

/* Only channels that exist: see src/lib/socials.ts. */
const CHANNELS = SOCIALS.map((s) => ({ ...s }));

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
