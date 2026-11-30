import type { Metadata } from "next";
import ModuleHeader from "@/components/lab/ModuleHeader";
import { HexSchematic } from "@/components/lab/Signatures";
import { OPERATOR } from "@/lib/operator";
import { SOCIALS } from "@/lib/socials";

export const metadata: Metadata = { title: "About · BBU", description: "Who runs BBU and why, the six disciplines it covers, and the rules it runs on." };

const FACES = [
  { name: "AI / ML", note: "Models trained, probed and taken apart until their behaviour makes sense." },
  { name: "Offensive security", note: "Systems attacked on purpose, to learn how they actually fail." },
  { name: "Computational physics", note: "Equations turned into code, then checked against reality." },
  { name: "Systems", note: "The layers underneath: operating systems, networks, the plumbing." },
  { name: "Simulation & robotics", note: "Worlds simulated first, machines built second." },
  { name: "Hardware", note: "Circuits and boards, because software eventually touches metal." },
];

const RULES = [
  { t: "Nothing invented", d: "No made-up projects, numbers or achievements. If it isn't real yet, it's labelled upcoming or it isn't here." },
  { t: "Show the working", d: "Write-ups include the method and the dead ends, not just the result." },
  { t: "Failures are logged", d: "What broke is part of the record. It's usually where the understanding came from." },
  { t: "Understand before shipping", d: "Building something you can't explain doesn't count as done." },
];

export default function AboutPage() {
  return (
    <>
      <ModuleHeader slug="about" lede="BBU is an independent engineering and research journey, kept in public. The bus is the structure everything else bolts to: this page is the spec sheet." />
      <section className="lab-sec operator" aria-labelledby="op-h">
        <div className="sec-head" data-rv>
          <span className="eyebrow">Operator</span>
          <h2 id="op-h">{OPERATOR.name || `@${OPERATOR.handle}`}</h2>
          {OPERATOR.role && <p className="op-role">{OPERATOR.role}</p>}
        </div>
        <div className="op-grid">
          <blockquote className="op-why" data-rv>
            {OPERATOR.why.map((p) => <p key={p.slice(0, 24)}>{p}</p>)}
          </blockquote>
          <ul className="op-links" data-rv aria-label="Where to find the work">
            {SOCIALS.map((s) => (
              <li key={s.label}><a href={s.href} target="_blank" rel="noreferrer"><span>{s.label} ↗</span><small>{s.detail}</small></a></li>
            ))}
          </ul>
        </div>
      </section>
      <section className="lab-sec" aria-labelledby="sub-h">
        <div className="sec-head" data-rv><span className="eyebrow">Subsystems</span><h2 id="sub-h">Six faces,<br />one structure.</h2></div>
        <HexSchematic faces={FACES} />
      </section>
      <section className="lab-sec" aria-labelledby="rules-h">
        <div className="sec-head" data-rv><span className="eyebrow">Operating constraints</span><h2 id="rules-h">The rules<br />it runs on.</h2></div>
        <ol className="rules">
          {RULES.map((r, i) => (
            <li key={r.t} data-rv style={{ ["--i" as string]: i }}>
              <span className="n">C{String(i + 1).padStart(2, "0")}</span><h3>{r.t}</h3><p>{r.d}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
