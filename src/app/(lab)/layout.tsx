import Link from "next/link";
import BbuMark from "@/components/BbuMark";
import { FlyIn, FooterTools, LabNav, Magnetic, Reveals } from "@/components/lab/Shell";
import { MODULES } from "@/lib/probe";
import "./lab.css";
import "./records.css";
import { SOCIALS } from "@/lib/socials";

/** Module pages: a lighter shell than the landing (no WebGL), entered through a wipe from the probe. */
export default function LabLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lab">
      <a href="#main" className="skip-link">Skip to content</a>
      <LabNav />
      <FlyIn>
        <main id="main" className="lab-main" tabIndex={-1} data-challenge="">{children}</main>
        <footer className="labfoot">
          <div className="labfoot-modules" aria-label="Modules">
            {MODULES.map((m) => (
              <Link key={m.slug} href={`/${m.slug}`} className="labfoot-mod">
                <span>{m.part}</span><b>{m.section}{m.upcoming && <i>Upcoming</i>}</b>
              </Link>
            ))}
          </div>
          <FooterTools />
          <div className="labfoot-row">
            <span className="mark-row"><BbuMark /><span className="wordmark">Build Break Understand</span></span>
            <span className="labfoot-soc">{SOCIALS.map((x) => <a key={x.label} href={x.href} target="_blank" rel="noreferrer">{x.label} ↗</a>)}</span>
            <Link href="/?at=orbit">Return to orbit ↑</Link>
          </div>
        </footer>
      </FlyIn>
      <Magnetic />
      <Reveals />
    </div>
  );
}
