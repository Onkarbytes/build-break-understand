import * as THREE from "three";
import { PLANET_RADIUS } from "./planet";

/** Sun direction for the establishing shot (the Director blends it toward the parked sun during the dive). */
export const SUN_INTRO = new THREE.Vector3(-270, 165, 225).normalize();

/** Opening shot length in seconds, and how long a skip takes to fast-forward to the end. */
export const INTRO_T = 8.5;
export const INTRO_SKIP_T = 1.1;
/** Camera height at the start of the shot, just under the cloud shell (clouds sit at 1.14 R). */
export const INTRO_R0 = PLANET_RADIUS * 1.13;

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

const cubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/** Radius and direction blend of the opening shot at progress u (0..1). */
export function introCurve(u: number) {
  const e = cubic(Math.min(1, Math.max(0, (u - 0.1) / 0.9)));
  return { e, dir: smooth((u - 0.15) / 0.85), look: smooth((u - 0.32) / 0.6), up: smooth((u - 0.2) / 0.7) };
}
