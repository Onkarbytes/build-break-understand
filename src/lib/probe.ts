import { R, TAU, lerp, type Sample, type V3 } from "./random";

export interface ProbeModule {
  /** Engineering name shown on the label, e.g. "Module 01 · Bus". */
  part: string;
  /** Site section the module opens. */
  section: string;
  /** Route of that section. */
  slug: string;
  description: string;
  /** Share of the particle budget. */
  weight: number;
  upcoming?: boolean;
}

/** Modules in build order. Each one is a door into a section of the site. */
export const MODULES: ProbeModule[] = [
  { part: "Module 01 · Bus", section: "About", slug: "about", description: "The structure everything else is bolted to: who is behind BBU and why it exists.", weight: 0.17 },
  { part: "Module 02 · Propulsion", section: "Projects", slug: "projects", description: "What actually moves: things built end to end, with source code you can inspect.", weight: 0.12 },
  { part: "Module 03 · Instrument boom", section: "Research", slug: "research", description: "Sensors pointed at hard questions: investigations and notes across AI, security and physics.", weight: 0.14 },
  { part: "Module 04 · Solar arrays", section: "Journal", slug: "journal", description: "Power collected a little every day: the running build log, including what broke.", weight: 0.27 },
  { part: "Module 05 · RTG power core", section: "Prometheus", slug: "prometheus", description: "Named for the one who stole fire. A computational science and simulation project, not started yet.", weight: 0.1, upcoming: true },
  { part: "Module 06 · High-gain antenna", section: "Contact", slug: "contact", description: "The link home: challenge the work, share what you know, or propose a collaboration.", weight: 0.2 },
];

/** Exploded-view offsets. Solar arrays (index 3) mirror their x offset per wing. */
export const EXPLODE: V3[] = [[0, 0, 0], [0, -1.5, 0], [0, 0.4, -1.6], [1.5, 0, 0], [0, -0.4, 1.6], [0, 1.7, 0]];
/** Label anchor on each module, in assembled coordinates. */
export const ANCHOR: V3[] = [[0, 0.3, 0.68], [0, -1.35, 0], [0, 0.3, -3.0], [3.4, 0, 0.55], [0, -0.3, 2.45], [1.1, 1.3, 0]];

function onLine(a: V3, b: V3, j: number): Sample {
  const t = R();
  return [lerp(a[0], b[0], t) + (R() - 0.5) * j, lerp(a[1], b[1], t) + (R() - 0.5) * j, lerp(a[2], b[2], t) + (R() - 0.5) * j];
}

/** Bus: hexagonal prism. Edges are dense, panels carry an MLI seam grid. */
function sampleBus(): Sample {
  const k = Math.floor(R() * 6), a0 = (k / 6) * TAU, a1 = ((k + 1) / 6) * TAU, rr = 0.75, m = R();
  const p0: V3 = [Math.cos(a0) * rr, 0, Math.sin(a0) * rr], p1: V3 = [Math.cos(a1) * rr, 0, Math.sin(a1) * rr];
  if (m < 0.35) {
    if (R() < 0.4) return onLine([p0[0], -0.6, p0[2]], [p0[0], 0.6, p0[2]], 0.012);
    const y = R() < 0.5 ? -0.6 : 0.6;
    return onLine([p0[0], y, p0[2]], [p1[0], y, p1[2]], 0.012);
  }
  if (m < 0.8) {
    let u = R(), v = -0.6 + R() * 1.2;
    if (R() < 0.5) u = Math.round(u * 4) / 4; else v = Math.round(v * 5) / 5;
    return [lerp(p0[0], p1[0], u), v, lerp(p0[2], p1[2], u)];
  }
  const t = Math.sqrt(R()), u2 = R(), yy = R() < 0.5 ? -0.6 : 0.6;
  return [t * lerp(p0[0], p1[0], u2), yy, t * lerp(p0[2], p1[2], u2)];
}

/** Propulsion: main engine bell plus four RCS thruster pods. */
function sampleProp(): Sample {
  const m = R(), a = R() * TAU;
  if (m < 0.7) {
    const t = R(), r = 0.12 + 0.36 * Math.pow(t, 1.6), y = -0.62 - t * 0.85;
    if (t < 0.06) return [Math.cos(a) * r, y, Math.sin(a) * r, 1];
    if (Math.abs(((t * 9) % 1) - 0.5) < 0.08 || R() < 0.55) return [Math.cos(a) * r, y, Math.sin(a) * r];
    return [Math.cos(a) * r * 0.98, y, Math.sin(a) * r * 0.98];
  }
  const k = Math.floor(R() * 4), ca = (k / 4) * TAU + TAU / 12, cx = Math.cos(ca) * 0.7, cz = Math.sin(ca) * 0.7;
  const dir = Math.floor(R() * 3), l = R() * 0.22, rr = 0.03 + l * 0.15, b = R() * TAU;
  if (dir === 0) return [cx + Math.cos(ca) * l, 0.5 + Math.cos(b) * rr, cz + Math.sin(ca) * l];
  if (dir === 1) return [cx + Math.cos(b) * rr, 0.5 + l, cz + Math.sin(b) * rr];
  return [cx + Math.cos(b) * rr, 0.5 - l, cz + Math.sin(b) * rr];
}

/** Instrument boom: triangular lattice truss toward -z ending in a sensor head, plus a short telescope. */
function sampleInstr(): Sample {
  const m = R(), z0 = -0.72, z1 = -2.85, ys = 0.3, tr = 0.09;
  const corner = (i: number, z: number): V3 => { const a = (i / 3) * TAU + 0.5; return [Math.cos(a) * tr, ys + Math.sin(a) * tr, z]; };
  if (m < 0.35) { const i = Math.floor(R() * 3); return onLine(corner(i, z0), corner(i, z1), 0.006); }
  if (m < 0.55) {
    const seg = Math.floor(R() * 12), za = lerp(z0, z1, seg / 12), zb = lerp(z0, z1, (seg + 1) / 12), j = Math.floor(R() * 3);
    return onLine(corner(j, za), corner((j + 1) % 3, zb), 0.006);
  }
  if (m < 0.82) {
    const f = Math.floor(R() * 3), u = R() - 0.5, v = R() - 0.5, s = R() < 0.5 ? -1 : 1;
    if (R() < 0.15) { const la = R() * TAU; return [Math.cos(la) * 0.11, ys + Math.sin(la) * 0.11, z1 - 0.21, 1]; }
    if (f === 0) return [s * 0.2, ys + v * 0.4, z1 - 0.1 + u * 0.2];
    if (f === 1) return [u * 0.4, ys + s * 0.2, z1 - 0.1 + v * 0.2];
    return [u * 0.4, ys + v * 0.4, z1 - 0.1 + s * 0.1];
  }
  const ta = R() * TAU, tl = R();
  return [-0.7 - tl * 0.55, -0.2 + Math.cos(ta) * 0.16, 0.25 + Math.sin(ta) * 0.16];
}

/** Solar arrays: two wings of four panels each, drawn as a cell grid with frames. */
function sampleSolar(): Sample {
  const side = R() < 0.5 ? -1 : 1, m = R();
  if (m < 0.06) { const yk = onLine([0.75, 0, 0], [1.15, 0, 0], 0.02); yk[0] *= side; return yk; }
  const panel = Math.floor(R() * 4), x0 = 1.15 + panel * 0.82, x1 = x0 + 0.76, u = R(), v = R();
  let x = lerp(x0, x1, u), z = lerp(-0.6, 0.6, v);
  const g = R();
  if (g < 0.3) { if (R() < 0.5) x = Math.round(u) * (x1 - x0) + x0; else z = Math.round(v) * 1.2 - 0.6; }
  else if (g < 0.75) { if (R() < 0.5) x = x0 + (Math.round(u * 6) / 6) * (x1 - x0); else z = -0.6 + (Math.round(v * 10) / 10) * 1.2; }
  return [x * side, (R() - 0.5) * 0.012, z];
}

/** RTG: finned cylinder on a strut toward +z, with a glowing core. */
function sampleRTG(): Sample {
  const m = R(), cz = 2.05, cy = -0.3;
  if (m < 0.12) return onLine([0, -0.2, 0.72], [0, cy, cz - 0.42], 0.01);
  const t = R(), z = cz - 0.4 + t * 0.8, a = R() * TAU;
  if (m < 0.2) { const r0 = R() * 0.08; return [Math.cos(a) * r0, cy + Math.sin(a) * r0, z, 1]; }
  if (m < 0.6) return [Math.cos(a) * 0.2, cy + Math.sin(a) * 0.2, z];
  const fin = Math.floor(R() * 8), fa = (fin / 8) * TAU, fr = 0.2 + R() * 0.26;
  return [Math.cos(fa) * fr, cy + Math.sin(fa) * fr, z];
}

/** High-gain antenna: parabolic dish with ribs and rings, three struts to the feed. */
function sampleDish(): Sample {
  const m = R(), base = 0.78, k = 0.28;
  if (m < 0.1) {
    const s = Math.floor(R() * 3), sa = (s / 3) * TAU, rr = 1.3;
    return onLine([Math.cos(sa) * rr, base + rr * rr * k, Math.sin(sa) * rr], [0, base + 0.95, 0], 0.008);
  }
  if (m < 0.14) { const fa = R() * TAU, fr = R() * 0.07; return [Math.cos(fa) * fr, base + 0.95 + R() * 0.12, Math.sin(fa) * fr, R() < 0.5 ? 1 : 0]; }
  let r = Math.sqrt(R()) * 1.4, a = R() * TAU;
  const g = R();
  if (g < 0.35) a = (Math.round((a / TAU) * 24) / 24) * TAU;
  else if (g < 0.65) r = Math.max(0.1, (Math.round((r / 1.4) * 6) / 6) * 1.4);
  return [Math.cos(a) * r, base + r * r * k, Math.sin(a) * r];
}

const SAMPLERS = [sampleBus, sampleProp, sampleInstr, sampleSolar, sampleRTG, sampleDish];

export interface Shard { c: V3; axis: V3; }
export interface ProbeCloud {
  count: number;
  target: Float32Array; color: Float32Array; part: Float32Array; rand: Float32Array;
  shardId: Float32Array; center: Float32Array; axis: Float32Array;
  shards: Shard[];
}

const BONE: V3 = [0.913, 0.905, 0.878], GRAPHITE: V3 = [0.47, 0.49, 0.5], LIME: V3 = [0.25, 0.52, 1.0]; // signal blue

/** Samples the probe into particles and groups them into rigid shards (0.5-unit cells per module). */
export function buildProbe(count: number, cell = 0.5): ProbeCloud {
  const target = new Float32Array(count * 3), color = new Float32Array(count * 3);
  const part = new Float32Array(count), rand = new Float32Array(count), shardId = new Float32Array(count);
  const center = new Float32Array(count * 3), axis = new Float32Array(count * 3);
  const map = new Map<string, number>();
  const acc: { sum: V3; n: number }[] = [];
  let idx = 0;
  for (let p = 0; p < MODULES.length; p++) {
    const n = p === MODULES.length - 1 ? count - idx : Math.round(count * MODULES[p].weight);
    for (let j = 0; j < n; j++, idx++) {
      const s = SAMPLERS[p]();
      target.set([s[0], s[1], s[2]], idx * 3);
      color.set(s[3] === 1 ? LIME : R() < 0.22 ? GRAPHITE : BONE, idx * 3);
      part[idx] = p; rand[idx] = R();
      const key = `${p}:${Math.floor(s[0] / cell)}:${Math.floor(s[1] / cell)}:${Math.floor(s[2] / cell)}`;
      let sh = map.get(key);
      if (sh === undefined) { sh = acc.length; map.set(key, sh); acc.push({ sum: [0, 0, 0], n: 0 }); }
      const a = acc[sh]; a.sum[0] += s[0]; a.sum[1] += s[1]; a.sum[2] += s[2]; a.n++;
      shardId[idx] = sh;
    }
  }
  const shards: Shard[] = acc.map((a) => {
    const ax: V3 = [R() - 0.5, R() - 0.5, R() - 0.5], l = Math.hypot(...ax) || 1;
    return { c: [a.sum[0] / a.n, a.sum[1] / a.n, a.sum[2] / a.n], axis: [ax[0] / l, ax[1] / l, ax[2] / l] };
  });
  for (let i = 0; i < count; i++) { const sh = shards[shardId[i]]; center.set(sh.c, i * 3); axis.set(sh.axis, i * 3); }
  return { count, target, color, part, rand, shardId, center, axis, shards };
}
