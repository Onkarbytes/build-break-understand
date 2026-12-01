import * as THREE from "three";
import { heightAt, PLANET_RADIUS, SEA_LEVEL } from "./planet";

/** Sun direction for the establishing shot (the Director blends it toward the parked sun during the dive). */
export const SUN_INTRO = new THREE.Vector3(-270, 165, 225).normalize();

/** Opening shot length in seconds, and how long a skip takes to fast-forward to the end. */
export const INTRO_T = 8.5;
export const INTRO_SKIP_T = 1.1;
/** Camera height for the ground pass: above the tree tops and the main cloud shell (1.14 R), under the ascent deck. */
export const INTRO_R0 = PLANET_RADIUS * 1.17;
/** The ascent cloud deck (Traffic's AscentClouds sit at 1.185 to 1.22 R): crossing it is the "Break" beat. */
export const PUNCH_R = PLANET_RADIUS * 1.2;
/** Scene units to km, the same Earth scaling the craft readouts use (planet radius 40 units = 6,371 km). */
export const introAltKm = (r: number) => Math.max(0, (r - INTRO_R0) * (6371 / PLANET_RADIUS));

/**
 * Word cues, as shot progress. "Build." lands on the ground pass, "Break." is not on this list because it
 * fires when the camera punches through the cloud deck (see Director), and "Understand." comes in as the
 * pull-back settles.
 */
export const CUE_BUILD = 0.035;
export const CUE_UNDERSTAND = 0.64;

/** Vertical field of view during the ground pass (a wider lens: the horizon low, the sun high, trees smaller). */
export const introFov = (portrait: boolean) => (portrait ? 78 : 58);

/** Establishing camera offset from the planet centre, without pointer parallax (see Director). */
export const establishOffset = (portrait: boolean) => (portrait ? new THREE.Vector3(0, -30, 300) : new THREE.Vector3(-74, 44, 235));

/**
 * Where the opening shot starts: a point on the planet just short of the dawn line, so the camera
 * looks along the ground toward a sunrise, then rises through the clouds and pulls back to the
 * establishing framing. n0 is the start direction from the planet centre, t the view direction
 * along the ground toward the sun, nF the establishing direction.
 */
const poses: Record<string, ReturnType<typeof computePose>> = {};
export const introPose = (portrait: boolean) => (poses[portrait ? "p" : "l"] ??= computePose(portrait));
function computePose(portrait: boolean) {
  const nF = establishOffset(portrait).normalize(), s = SUN_INTRO;
  const w = s.clone().addScaledVector(nF, -s.dot(nF)).normalize().negate(); // along the surface, away from the sun
  const dF = nF.dot(s), dW = w.dot(s), A = Math.hypot(dF, dW), delta = Math.atan2(dW, dF);
  const b = delta + Math.acos(Math.min(1, 0.08 / Math.max(A, 1e-3)));
  const n0 = nF.clone().multiplyScalar(Math.cos(b)).addScaledVector(w, Math.sin(b)).normalize();
  const t = s.clone().addScaledVector(n0, -s.dot(n0)).normalize();
  return { n0, t, nF };
}

/**
 * Planet spin (rotation.y, with the resting tilt of 0.25 on x) that puts a coastline under the opening
 * shot: forest under the camera, open sea toward the sunrise so the sun has water to glint on. The planet
 * otherwise spins freely, so without this every visit opened on a random patch (often a wall of trees).
 */
const spins: Record<string, number> = {};
export const introSpin = (portrait: boolean) => (spins[portrait ? "p" : "l"] ??= computeSpin(portrait));
function computeSpin(portrait: boolean) {
  const { n0, t } = introPose(portrait);
  const tilt = new THREE.Matrix4().makeRotationX(-0.25), spin = new THREE.Matrix4(), v = new THREE.Vector3();
  const land = (dir: THREE.Vector3, a: number) => {
    v.copy(dir).applyMatrix4(tilt).applyMatrix4(spin.makeRotationY(-a));
    return heightAt(v.x, v.y, v.z) - SEA_LEVEL;
  };
  const along = (k: number) => n0.clone().multiplyScalar(Math.cos(k)).addScaledVector(t, Math.sin(k));
  let best = 0, bestScore = -Infinity;
  for (let i = 0; i < 720; i++) {
    const a = (i / 720) * Math.PI * 2;
    const here = land(n0, a), near = land(along(0.05), a);
    let sea = 0;
    for (let k = 0.1; k <= 0.34; k += 0.04) sea += land(along(k), a) < -0.01 ? 1 : 0;
    // gentle forest under the camera (no mountains in the lens), land just ahead, then open water
    const score = (here > 0.02 && here < 0.12 ? 2 : -2) + (near > 0.01 && near < 0.14 ? 1 : 0) + sea * 0.6;
    if (score > bestScore) { bestScore = score; best = a; }
  }
  return best;
}

/** CSS cubic-bezier(x1, y1, x2, y2) timing, solved for y at x. */
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (s: number) => ((ax * s + bx) * s + cx) * s, dX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let s = x;
    for (let i = 0; i < 6; i++) { const d = dX(s); if (Math.abs(d) < 1e-6) break; s -= (X(s) - x) / d; }
    s = Math.min(1, Math.max(0, s));
    return ((ay * s + by) * s + cy) * s;
  };
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const c = clamp(x); return c * c * (3 - 2 * c); };
// slow start, a hard climb through the deck, then a long settle out to the establishing distance
const climb = bezier(0.62, 0, 0.1, 1);
const sweep = bezier(0.45, 0, 0.15, 1);

/**
 * The shot at progress u (0..1).
 * e: radius blend, in log space, from INTRO_R0 to the establishing distance.
 * dir: how far the camera has swung from the ground point to the establishing direction.
 * horizon: 1 while it looks along the ground at the sunrise, 0 once it looks back at the planet.
 * look: blend from the planet centre to the establishing look target (planet framed right, copy left).
 * up: blend of the camera up vector from the local vertical to world up.
 * fov: 1 = the wide ground lens, 0 = the establishing lens.
 */
export function introCurve(u: number) {
  return {
    e: climb(clamp((u - 0.24) / 0.76)),
    dir: sweep(clamp((u - 0.3) / 0.7)),
    horizon: 1 - smooth((u - 0.36) / 0.3),
    look: smooth((u - 0.52) / 0.42),
    up: smooth((u - 0.3) / 0.55),
    fov: 1 - smooth((u - 0.3) / 0.6),
  };
}
