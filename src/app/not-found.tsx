import Link from "next/link";
import { Static } from "@/components/lab/Signatures";
import type { Metadata } from "next";
import "./(lab)/lab.css";

export const metadata: Metadata = { title: "Lost signal · BBU", description: "Nothing is transmitting at this address." };

export default function NotFound() {
  return (
    <main className="lost">
      <Static />
      <div className="lost-body">
        <span className="eyebrow">Error 404 · Telemetry dropout</span>
        <h1>Lost signal.</h1>
        <p>Whatever was meant to be at this address isn&apos;t transmitting. It may never have existed, or it moved.</p>
        <Link href="/?at=orbit" className="hello"><span>Return to orbit</span><i aria-hidden="true">↑</i></Link>
        <p className="lost-kon">Or press <kbd>/</kbd> and type <code>ls</code> to see what is transmitting.</p>
      </div>
    </main>
  );
}
