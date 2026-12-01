import Link from "next/link";
import { VERSION } from "@/lib/brand";
import { MODULES } from "@/lib/probe";

/*
 * The probe as an engineering drawing, for reading mode: no WebGL, just line work on a blueprint grid.
 * The geometry is the same probe the mission patch draws (centred on the bus, y down). The whole probe is the
 * general arrangement (sheet 00, on the reading home); each module page shows a detail view of its own part,
 * the same drawing zoomed in with that part traced in signal blue. Not to scale, and it says so.
 */

type Part = { slug: string; d: string; box: [number, number, number, number]; balloon: [number, number]; anchor: [number, number] };

const cells = (x0: number) => [1, 2, 3, 4].map((k) => `M${x0 + k * 30},-34v68`).join("");
const fins = [56, 72, 88, 104].map((y) => `M90,${y}h9M64,${y}h-9`).join("");

const PARTS: Part[] = [
  { slug: "about", d: "M62.4,36L0,72L-62.4,36L-62.4,-36L0,-72L62.4,-36Z", box: [-120, -110, 240, 220], balloon: [-300, 150], anchor: [-40, 50] },
  { slug: "projects", d: "M-16,58h32v12h-32zM-22,70H22L46,140H-46Z", box: [-110, 30, 220, 150], balloon: [-150, 220], anchor: [-30, 120] },
  { slug: "research", d: "M-58,-40L-150,-150L-138,-162L-46,-52ZM-176,-190h40v40h-40z", box: [-230, -230, 230, 230], balloon: [-300, -210], anchor: [-176, -170] },
  { slug: "journal", d: `M-262,-34h150v68h-150zM112,-34h150v68h-150z${cells(-262)}${cells(112)}M-112,0H-62M62,0H112`, box: [-300, -80, 600, 160], balloon: [300, -110], anchor: [240, -34] },
  { slug: "prometheus", d: `M64,44h26v74h-26z${fins}`, box: [20, 20, 120, 130], balloon: [250, 190], anchor: [96, 110] },
  { slug: "contact", d: "M-74,-132A74,24 0 0 1 74,-132ZM0,-68V-132M0,-132V-150M-8,-150h16", box: [-120, -200, 240, 150], balloon: [170, -215], anchor: [50, -146] },
];

/** Hatching on the bus and the RTG, and the blueprint grid, as SVG patterns (ids are per drawing). */
function Defs({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`${id}-hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="7" className="dw-hatch" />
      </pattern>
    </defs>
  );
}

export default function ProbeDrawing({ focus, sheet = true, linked = false, id = "dw" }: {
  /** A module slug: draw that part's detail view instead of the whole probe. */
  focus?: string;
  /** Show the title block. */
  sheet?: boolean;
  /** Balloons link to the module pages (the reading home). */
  linked?: boolean;
  id?: string;
}) {
  const f = focus ? PARTS.find((p) => p.slug === focus) : undefined;
  const view = f ? f.box : [-420, -260, 840, 520];
  const mod = f ? MODULES.find((m) => m.slug === f.slug) : undefined;
  const n = (slug: string) => String(MODULES.findIndex((m) => m.slug === slug) + 1).padStart(2, "0");
  return (
    <figure className={`drawing${f ? " is-detail" : ""}`}>
      <svg viewBox={view.join(" ")} preserveAspectRatio="xMidYMid meet" role="img"
        aria-label={f && mod ? `Drawing: detail of the ${mod.part.split(" · ")[1]} (${mod.section})` : "Drawing: the probe's general arrangement, with each module numbered"}>
        <Defs id={id} />
        {/* centre lines */}
        <path className="dw-centre" d="M-400,0H400M0,-240V240" />
        {PARTS.map((p) => (
          <path key={p.slug} d={p.d} className={`dw-part${f ? (f.slug === p.slug ? " is-on" : " is-off") : ""}`}
            fill={p.slug === "about" || p.slug === "prometheus" ? `url(#${id}-hatch)` : undefined} />
        ))}
        {/* balloons: on the general arrangement, every module; on a detail view, just this one */}
        {PARTS.filter((p) => !f || p.slug === f.slug).map((p) => {
          const mod2 = MODULES.find((m) => m.slug === p.slug)!;
          const [bx, by] = f ? [f.box[0] + f.box[2] - 26, f.box[1] + 26] : p.balloon;
          const r = f ? Math.max(9, f.box[2] / 22) : 17;
          const body = (
            <g className="dw-callout">
              <path className="dw-leader" d={`M${bx},${by}L${p.anchor[0]},${p.anchor[1]}`} />
              <circle className="dw-anchor" cx={p.anchor[0]} cy={p.anchor[1]} r={f ? r / 6 : 2.6} />
              <circle className="dw-balloon" cx={bx} cy={by} r={r} />
              <text className="dw-n" x={bx} y={by} style={{ fontSize: r * 0.8 }}>{n(p.slug)}</text>
              {!f && <text className="dw-name" x={bx + (bx < 0 ? -26 : 26)} y={by + 5} textAnchor={bx < 0 ? "end" : "start"}>{mod2.section}</text>}
            </g>
          );
          return linked ? <Link key={p.slug} href={`/${p.slug}`} aria-label={`${n(p.slug)}: ${mod2.section}`}>{body}</Link> : <g key={p.slug}>{body}</g>;
        })}
      </svg>
      {sheet && (
        <figcaption className="dw-block">
          <span><b>{f && mod ? `Detail ${n(f.slug)}` : "General arrangement"}</b>{f && mod ? mod.part.split(" · ")[1] : "BBU probe"}</span>
          <span><b>Sheet</b>{f ? n(f.slug) : "00"} of 06</span>
          <span><b>Scale</b>Not to scale</span>
          <span><b>Rev</b>{VERSION}</span>
        </figcaption>
      )}
    </figure>
  );
}
