import Link from "next/link";
import { PHASES, ago, phaseIndex, type Mission } from "@/lib/missions";
import { fmtDate } from "@/lib/content";

/*
 * The mission board. Freshness is altitude: a mission updated recently flies in a low orbit close to the planet,
 * and drifts outward as its last update gets older, until the signal is lost. A mission that hasn't started sits
 * on the pad. The rows underneath carry the same facts in words.
 */

const CX = -70, CY = 200, PLANET = 160;
/** Days since the last update to orbit radius: a continuous drift outward, capped past "lost signal". */
const altitude = (days: number) => {
  const stops: [number, number][] = [[0, 250], [14, 330], [45, 500], [90, 670], [180, 860]];
  for (let i = 1; i < stops.length; i++) {
    const [d0, r0] = stops[i - 1], [d1, r1] = stops[i];
    if (days <= d1) return r0 + ((days - d0) / (d1 - d0)) * (r1 - r0);
  }
  return 860;
};
const RINGS = [
  { r: 330, label: "Live", note: "updated in the last 14 days" },
  { r: 500, label: "Steady", note: "within 45 days" },
  { r: 670, label: "Fading", note: "within 90 days" },
  { r: 860, label: "Lost signal", note: "quiet for longer" },
];
const at = (r: number, deg: number) => { const a = (deg * Math.PI) / 180; return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) }; };

export function OrbitBoard({ missions }: { missions: Mission[] }) {
  const flying = missions.filter((m) => m.days !== null);
  const pad = missions.filter((m) => m.days === null);
  // spread the flying ones over the visible arc, freshest highest
  const spread = (i: number, n: number, span: number) => (n <= 1 ? -8 : -span + (i / (n - 1)) * span * 2);
  return (
    <figure className="ms-orbits" aria-label="Missions placed by how recently they were updated">
      <svg viewBox="0 0 1000 400" preserveAspectRatio="xMinYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="ob-atmo" cx={CX} cy={CY} r={PLANET + 60} gradientUnits="userSpaceOnUse">
            <stop offset="0.72" stopColor="#1F6BFF" stopOpacity="0.35" />
            <stop offset="1" stopColor="#1F6BFF" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ob-body" cx={CX + 40} cy={CY - 50} r={PLANET * 1.2} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#1b2a3a" />
            <stop offset="1" stopColor="#0c1016" />
          </radialGradient>
        </defs>
        {RINGS.map((g, i) => {
          // labels sit on one line above the satellites, where each ring crosses it
          const lab = at(g.r, (Math.asin(-84 / g.r) * 180) / Math.PI);
          return (
            <g key={g.label} className={`ob-ring is-${i}`}>
              <circle cx={CX} cy={CY} r={g.r} />
              <text x={lab.x + 8} y={lab.y - 6}>{g.label}</text>
            </g>
          );
        })}
        <circle cx={CX} cy={CY} r={PLANET + 60} fill="url(#ob-atmo)" />
        <circle cx={CX} cy={CY} r={PLANET} fill="url(#ob-body)" className="ob-planet" />
        <path className="ob-limb" d={`M ${at(PLANET, -70).x} ${at(PLANET, -70).y} A ${PLANET} ${PLANET} 0 0 1 ${at(PLANET, 70).x} ${at(PLANET, 70).y}`} />
        {flying.map((m, i) => {
          const r = altitude(m.days ?? 0), p = at(r, spread(i, flying.length, 13));
          const src = at(PLANET, spread(i, flying.length, 13) * 1.4);
          return (
            <g key={m.key} className={`ob-sat tone-${m.signal.tone}${m.phase === "broke" ? " is-broke" : ""}`}>
              {m.signal.bars > 0 && <line className="ob-link" x1={src.x} y1={src.y} x2={p.x} y2={p.y} />}
              {m.signal.bars > 0 && <circle className="ob-ping" cx={p.x} cy={p.y} r="9" />}
              <g transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>
                <rect x="-5" y="-5" width="10" height="10" className="ob-bus" />
                <path d="M -18 -3 H -7 V 3 H -18 Z M 7 -3 H 18 V 3 H 7 Z" className="ob-panels" />
              </g>
              <text x={p.x + 26} y={p.y + 4} className="ob-name">{m.name}</text>
              <text x={p.x + 26} y={p.y + 20} className="ob-meta">{m.signal.label} · {ago(m.days)}</text>
            </g>
          );
        })}
        {pad.map((m, i) => {
          const p = at(PLANET, 28 + i * 14);
          return (
            <g key={m.key} className="ob-sat is-pad">
              <g transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${28 + i * 14})`}>
                <path d="M 0 -6 L 16 0 L 0 6 Z" className="ob-rocket" />
              </g>
              <text x={p.x + 26} y={p.y + 4} className="ob-name">{m.name}</text>
              <text x={p.x + 26} y={p.y + 20} className="ob-meta">On the pad · not launched</text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        Altitude is freshness: a mission flies low while it&apos;s being updated and drifts outward as it goes quiet.
        {" "}{RINGS.map((g) => `${g.label}: ${g.note}`).join(". ")}.
      </figcaption>
    </figure>
  );
}

/** One row per mission: phase on BBU's cycle, the status as written, last update, signal and open failures. */
export function MissionRows({ missions }: { missions: Mission[] }) {
  return (
    <ol className="ms-list">
      {missions.map((m) => {
        const idx = phaseIndex(m.phase);
        return (
          <li key={m.key} className={`ms is-${m.phase}`}>
            <div className="ms-main">
              <h3 className="ms-name">
                {m.external
                  ? <a href={m.href} target="_blank" rel="noreferrer">{m.name} <span aria-hidden="true">↗</span></a>
                  : <Link href={m.href}>{m.name}</Link>}
              </h3>
              <p className="ms-disc">{[m.kind === "projects" ? "Project" : "Research", m.discipline].filter(Boolean).join(" · ")}</p>
              <p className="ms-sum">{m.summary}</p>
            </div>
            <div className="ms-phase" aria-label={`Phase: ${PHASES[idx].label}${m.status ? ` (status: ${m.status})` : ""}`}>
              <ol className="ms-track" aria-hidden="true">
                {PHASES.map((p, k) => <li key={p.key} className={`${k < idx ? "is-past" : ""}${k === idx ? " is-now" : ""} ph-${p.key}`}><i /><span>{p.label}</span></li>)}
              </ol>
              <p className="ms-now"><b>{PHASES[idx].label}</b>{m.status && m.status !== PHASES[idx].label ? <> · {m.status}</> : null}{m.paused ? " (paused)" : ""}</p>
            </div>
            <div className="ms-sig">
              <span className={`ms-bars tone-${m.signal.tone}`} aria-hidden="true">{[1, 2, 3].map((b) => <i key={b} className={b <= m.signal.bars ? "on" : ""} />)}</span>
              <span className="ms-sig-l">{m.signal.label}</span>
              <span className="ms-upd">{m.updated ? <>Updated <time dateTime={m.updated}>{fmtDate(m.updated)}</time>, {ago(m.days)}</> : "No updates yet"}</span>
              {m.open > 0 && <Link href={m.standing ? "/failures" : `${m.href}#broke-h`} className="ms-open">{m.open} open {m.open === 1 ? "failure" : "failures"}</Link>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
