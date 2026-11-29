export function StatusPill({ draft }: { draft: boolean }) {
  return <span className={`st-pill ${draft ? "is-draft" : "is-live"}`}><i aria-hidden="true" />{draft ? "Draft" : "Published"}</span>;
}
