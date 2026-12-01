import Link from "next/link";
import { MODULES } from "@/lib/probe";

/** Page header shared by the module pages: which part of the probe this is, the section name, and a one-line brief. */
export default function ModuleHeader({ slug, title, lede, children }: { slug: string; title?: string; lede?: string; children?: React.ReactNode }) {
  const i = MODULES.findIndex((m) => m.slug === slug);
  const m = MODULES[i];
  const prev = MODULES[(i + MODULES.length - 1) % MODULES.length], next = MODULES[(i + 1) % MODULES.length];
  return (
    <header className="modhead">
      <div className="modhead-meta">
        <span className="eyebrow">{m.part}{m.upcoming ? " · Upcoming" : ""}</span>
        <span className="modhead-step">
          <Link href={`/${prev.slug}`} data-dir="prev" aria-label={`Previous module: ${prev.section}`}>←</Link>
          <span>{String(i + 1).padStart(2, "0")} / {String(MODULES.length).padStart(2, "0")}</span>
          <Link href={`/${next.slug}`} data-dir="next" aria-label={`Next module: ${next.section}`}>→</Link>
        </span>
      </div>
      <h1 className="modhead-title" aria-label={title ?? m.section}>
        {(title ?? m.section).split("").map((c, k) => <span key={k} style={{ ["--k" as string]: k }} aria-hidden="true">{c === " " ? " " : c}</span>)}
      </h1>
      <p className="modhead-lede">{lede ?? m.description}</p>
      {children}
    </header>
  );
}
