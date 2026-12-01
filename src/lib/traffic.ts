import * as THREE from "three";
import { PLANET_RADIUS } from "./planet";

/**
 * Life around the planet: satellites, a station, a tracked debris fragment, and a few flights.
 * Positions are a pure function of time, so the Director can frame a craft in the same frame it moves.
 * Orbital readouts use the scene's own geometry scaled to Earth (planet radius 40 units = 6,371 km).
 */
export type CraftModel = "sat" | "station" | "debris" | "plane";
export interface Craft {
  name: string;
  kind: string;
  model: CraftModel;
  /** Orbit radius in planet radii. */
  r: number;
  /** Orbit-plane normal (any length). */
  n: [number, number, number];
  phase: number;
  blurb: string;
}

export const KM_PER_UNIT = 6371 / PLANET_RADIUS;
const MU = 398600.4418; // km^3/s^2, Earth
/** Angular speed on screen. Kepler's third law keeps outer orbits slower than inner ones. */
const W0 = 0.17;
export const angularSpeed = (c: Craft) => (c.model === "plane" ? 0.045 : W0 * Math.pow(c.r, -1.5));

export const CRAFT: Craft[] = [
  { name: "Relay satellite", kind: "Communications", model: "sat", r: 1.34, n: [0.25, 1, -0.3], phase: 0.6,
    blurb: "Passes messages between the ground station and the probe whenever the planet is in the way." },
  { name: "Weather satellite", kind: "Polar orbit", model: "sat", r: 1.22, n: [1, 0.12, 0.35], phase: 2.4,
    blurb: "Crosses both poles every orbit, so the whole planet turns underneath it once a day." },
  { name: "Orbital station", kind: "Crewed laboratory", model: "station", r: 1.44, n: [-0.45, 1, 0.5], phase: 4.1,
    blurb: "A place to run experiments that cannot be run under gravity." },
  { name: "Survey satellite", kind: "Mapping", model: "sat", r: 1.58, n: [0.8, 0.5, -0.9], phase: 1.2,
    blurb: "Images the ground in long strips, one orbit at a time, until the map is complete." },
  { name: "Debris fragment 2291-A", kind: "Tracked debris", model: "debris", r: 1.66, n: [-0.2, 1, 0.9], phase: 5.3,
    blurb: "Tracked, harmless for now. Keep scrolling: in Act 02 it finds the probe." },
  { name: "Night flight", kind: "Commercial flight", model: "plane", r: 1.045, n: [0.3, 1, 0.15], phase: 0.3,
    blurb: "Flies a great circle: the shortest path between two points on a sphere." },
  { name: "Cargo flight", kind: "Commercial flight", model: "plane", r: 1.05, n: [-0.7, 0.6, 0.4], phase: 3.0,
    blurb: "Freight flies at night too. Look for the blinking navigation lights." },
  { name: "Long-haul flight", kind: "Commercial flight", model: "plane", r: 1.048, n: [0.6, 0.45, -0.7], phase: 4.8,
    blurb: "Ten hours in the air is a short arc at this scale." },
];

/** Orthonormal basis (a, b) of each orbit plane. */
export const BASES = CRAFT.map((c) => {
  const n = new THREE.Vector3(...c.n).normalize();
  const a = new THREE.Vector3(0, 1, 0).cross(n);
  if (a.lengthSq() < 1e-4) a.set(1, 0, 0);
  a.normalize();
  const b = new THREE.Vector3().crossVectors(n, a).normalize();
  return { n, a, b };
});

/** Orbit angle of craft i at time t. */
export const craftAngle = (i: number, t: number) => CRAFT[i].phase + angularSpeed(CRAFT[i]) * t;

/** Position of craft i relative to the planet centre, at orbit angle th. */
export function craftLocal(i: number, th: number, out = new THREE.Vector3()) {
  const { a, b } = BASES[i], r = CRAFT[i].r * PLANET_RADIUS;
  return out.copy(a).multiplyScalar(Math.cos(th) * r).addScaledVector(b, Math.sin(th) * r);
}

/** World position of craft i at time t, for a planet centred at c. */
export const craftWorld = (i: number, t: number, c: THREE.Vector3, out = new THREE.Vector3()) => craftLocal(i, craftAngle(i, t), out).add(c);

/** Honest readouts: what this orbit would be around Earth, at the scene's scale. */
export function readout(c: Craft) {
  const a = c.r * 6371, alt = a - 6371;
  const fmt = (x: number) => Math.round(x).toLocaleString("en-US");
  if (c.model === "plane") return [["Real height", "11 km"], ["Speed", "900 km/h"], ["Drawn at", `${fmt(alt)} km`]];
  const period = (2 * Math.PI * Math.sqrt((a * a * a) / MU)) / 60, v = Math.sqrt(MU / a);
  return [["Altitude", `${fmt(alt)} km`], ["Period", `${fmt(period)} min`], ["Speed", `${v.toFixed(1)} km/s`]];
}

/** The probe's own orbit, scaled the same way (orbit radius 72 units). */
export const PROBE_ORBIT_R = 72 / PLANET_RADIUS;
