import Link from "next/link";

/**
 * Header for the lab's record pages (failure ledger, mission board, video logs): the module header's type and
 * motion, with a trail back to the module the page belongs to instead of the previous/next arrows.
 * Long titles are sized by their length so they stay on one line (--len).
 */
export default function PageHeader({ trail, title, lede, aside, children }: {
  trail: { href?: string; label: string }[];
  title: string;
  lede: React.ReactNode;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="modhead">
      <div className="modhead-meta">
        <nav className="eyebrow trail" aria-label="Breadcrumb">
          {trail.map((t, i) => (
            <span key={t.label}>
              {i > 0 && <span className="trail-sep" aria-hidden="true">/</span>}
              {t.href ? <Link href={t.href}>{t.label}</Link> : <span aria-current="page">{t.label}</span>}
            </span>
          ))}
        </nav>
        {aside && <div className="modhead-aside">{aside}</div>}
      </div>
      <h1 className="modhead-title is-fit" aria-label={title} style={{ ["--len" as string]: title.length }}>
        {title.split("").map((c, k) => <span key={k} style={{ ["--k" as string]: k }} aria-hidden="true">{c === " " ? "\u00a0" : c}</span>)}
      </h1>
      <div className="modhead-lede">{lede}</div>
      {children}
    </header>
  );
}
