import * as THREE from "three";

/** Planet radius and orbit radius, in scene units (the probe is about 9 units across). */
export const PLANET_RADIUS = 40;
export const ORBIT_RADIUS = 72;
export const SEA_LEVEL = 0.035;

/** Orbit plane basis. The probe sits at the origin; the planet moves around it. */
export const ORBIT_U = new THREE.Vector3(1, 0.28, 0.12).normalize();
export const ORBIT_V = (() => {
  const v = new THREE.Vector3(-0.2, 0.8, 0.55);
  return v.addScaledVector(ORBIT_U, -v.dot(ORBIT_U)).normalize();
})();
/** Planet centre once the probe is parked overhead (orbit angle π/2). */
export const PLANET_PARKED = ORBIT_V.clone().multiplyScalar(-ORBIT_RADIUS);

export function orbitOffset(theta: number, out = new THREE.Vector3()) {
  return out.copy(ORBIT_U).multiplyScalar(Math.cos(theta) * ORBIT_RADIUS).addScaledVector(ORBIT_V, Math.sin(theta) * ORBIT_RADIUS);
}

function hash3(x: number, y: number, z: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (a: number, b: number, d: number) => hash3(xi + a, yi + b, zi + d);
  const x00 = c(0, 0, 0) + (c(1, 0, 0) - c(0, 0, 0)) * u, x10 = c(0, 1, 0) + (c(1, 1, 0) - c(0, 1, 0)) * u;
  const x01 = c(0, 0, 1) + (c(1, 0, 1) - c(0, 0, 1)) * u, x11 = c(0, 1, 1) + (c(1, 1, 1) - c(0, 1, 1)) * u;
  const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}
function fbm(x: number, y: number, z: number) {
  let s = 0, a = 0.5, f = 1;
  for (let o = 0; o < 5; o++) { s += a * noise3(x * f + 11.3, y * f + 4.7, z * f + 7.1); f *= 2.03; a *= 0.5; }
  return s - 0.5;
}

/** Terrain height for a unit direction. Above SEA_LEVEL is land. */
export const heightAt = (x: number, y: number, z: number) => fbm(x * 1.7, y * 1.7, z * 1.7) + 0.06 * Math.cos(y * 3.0);
export const radiusAt = (h: number) =>
  h > SEA_LEVEL ? PLANET_RADIUS * (1.012 + (h - SEA_LEVEL) * 0.24) : PLANET_RADIUS * (0.985 + Math.max(h, -0.3) * 0.035);

const PAL = {
  deep: [0.04, 0.16, 0.46], mid: [0.07, 0.36, 0.78], shallow: [0.16, 0.7, 0.92], sand: [0.95, 0.8, 0.52],
  grass: [0.5, 0.82, 0.29], forest: [0.22, 0.6, 0.28], rock: [0.6, 0.52, 0.45], snow: [0.96, 0.95, 0.92],
};

/** Flat-shaded, displaced icosphere with per-face biome colours. */
export function buildTerrain(detail: number) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3), hv = new Float32Array(pos.count), v = new THREE.Vector3(), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const h = heightAt(v.x, v.y, v.z); hv[i] = h;
    v.multiplyScalar(radiusAt(h)); pos.setXYZ(i, v.x, v.y, v.z);
  }
  for (let i = 0; i < pos.count; i += 3) {
    const hf = (hv[i] + hv[i + 1] + hv[i + 2]) / 3;
    const lat = Math.abs((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3 / PLANET_RADIUS);
    const e = hf - SEA_LEVEL;
    let c: number[];
    if (lat > 0.9 - hash3(i, 1, 2) * 0.05) c = PAL.snow;
    else if (e < 0) c = hf < -0.16 ? PAL.deep : hf < -0.02 ? PAL.mid : PAL.shallow;
    else c = e < 0.02 ? PAL.sand : e < 0.085 ? PAL.grass : e < 0.15 ? PAL.forest : e < 0.2 ? PAL.rock : PAL.snow;
    const jit = 0.93 + hash3(i, 7, 3) * 0.12;
    tmp.setRGB(c[0] * jit, c[1] * jit, c[2] * jit, THREE.SRGBColorSpace); // palette is authored in sRGB
    for (let q = 0; q < 3; q++) col.set([tmp.r, tmp.g, tmp.b], (i + q) * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Tree transforms on lowland, plus a list of land directions for other props. */
export function placeTrees(n: number) {
  const matrices: THREE.Matrix4[] = [], colors: THREE.Color[] = [], land: THREE.Vector3[] = [];
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (let tries = 0; matrices.length < n && tries < 60000; tries++) {
    v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
    if (v.lengthSq() > 1 || v.lengthSq() < 0.01) continue;
    v.normalize();
    const h = heightAt(v.x, v.y, v.z), e = h - SEA_LEVEL;
    if (e < 0.025 || e > 0.16 || Math.abs(v.y) > 0.8) continue;
    if (land.length < 400) land.push(v.clone());
    const size = 0.55 + Math.random() * 0.7;
    q.setFromUnitVectors(UP, v);
    s.set(size * 0.8, size * 1.15, size * 0.8);
    matrices.push(new THREE.Matrix4().compose(v.clone().multiplyScalar(radiusAt(h) + size * 0.7), q, s));
    colors.push(new THREE.Color().setRGB(0.15 + Math.random() * 0.2, 0.55 + Math.random() * 0.25, 0.2 + Math.random() * 0.12, THREE.SRGBColorSpace));
  }
  return { matrices, colors, land };
}

/** Small seeded PRNG (mulberry32), so a layout is the same on every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cloud deck height: just over the highest peaks (~1.08). At 1.14 the deck showed as a gap of empty space at the limb. */
const CLOUD_SHELL = PLANET_RADIUS * 1.1;

/**
 * Clustered cloud puffs on a shell above the surface. Cluster centres sit on a golden-angle lattice (with a little
 * seeded jitter) between latitudes +-48 degrees, so they are spread evenly: random centres piled clusters on top of
 * each other, which read as a white wall when a pile came round to the limb. Each cluster's puffs lie in its tangent
 * plane on the shell (no radial stacking), and are flat radially so side-on they read as a thin deck.
 */
export function placeClouds(clusters: number) {
  const rnd = seeded(7), out: THREE.Matrix4[] = [], q = new THREE.Quaternion(), s = new THREE.Vector3(), n = new THREE.Vector3();
  const GA = Math.PI * (3 - Math.sqrt(5)), Y = 0.75;
  for (let i = 0; i < clusters; i++) {
    // Fibonacci lattice on the band |y| <= 0.75, jittered by under half a cell
    const y = Y * (1 - (2 * (i + 0.5)) / clusters) + (rnd() - 0.5) * (1.2 * Y / clusters);
    const r = Math.sqrt(1 - y * y), a = i * GA + (rnd() - 0.5) * 0.35;
    const cd = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).normalize();
    const t1 = new THREE.Vector3().crossVectors(cd, UP).normalize(), t2 = new THREE.Vector3().crossVectors(cd, t1);
    const nb = 3 + Math.floor(rnd() * 3);
    for (let b = 0; b < nb; b++) {
      const off = t1.clone().multiplyScalar((b - nb / 2) * 1.5 + rnd() * 0.6).add(t2.clone().multiplyScalar((rnd() - 0.5) * 1.4));
      n.copy(cd).multiplyScalar(CLOUD_SHELL).add(off).normalize();
      const p = n.clone().multiplyScalar(CLOUD_SHELL); // back onto the shell: every puff at the same height
      const cs = 1.1 + rnd() * 1.1 - Math.abs(b - nb / 2) * 0.25;
      q.setFromUnitVectors(UP, n);
      out.push(new THREE.Matrix4().compose(p, q, s.set(cs * 1.35, cs * 0.4, cs * 1.05)));
    }
  }
  return out;
}

/** Night-side settlement lights: clusters of points on lowland, with a size and seed per light. */
export function placeCityLights(clusters: number) {
  const pos: number[] = [], size: number[] = [], seed: number[] = [];
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  let made = 0;
  for (let tries = 0; made < clusters && tries < 20000; tries++) {
    c.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
    if (c.lengthSq() > 1 || c.lengthSq() < 0.01) continue;
    c.normalize();
    const e = heightAt(c.x, c.y, c.z) - SEA_LEVEL;
    if (e < 0.005 || e > 0.16 || Math.abs(c.y) > 0.82) continue;
    made++;
    const n = 12 + Math.floor(Math.random() * 40), spread = 0.015 + Math.random() * 0.05;
    for (let i = 0; i < n; i++) {
      const g = () => (Math.random() + Math.random() + Math.random() - 1.5) * spread;
      v.set(c.x + g(), c.y + g(), c.z + g()).normalize();
      const h = heightAt(v.x, v.y, v.z);
      if (h - SEA_LEVEL < 0.002) continue;
      v.multiplyScalar(radiusAt(h) + 0.12);
      pos.push(v.x, v.y, v.z);
      const core = i < 3;
      size.push(core ? 1.8 + Math.random() : 0.7 + Math.random() * 0.9);
      seed.push(Math.random());
    }
  }
  return { pos: new Float32Array(pos), size: new Float32Array(size), seed: new Float32Array(seed) };
}
