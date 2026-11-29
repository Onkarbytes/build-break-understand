"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BRAND } from "@/lib/brand";
import { foilNormalTexture, heatTintTexture, radiatorTexture, solarCellTexture } from "@/lib/textures";
import { TAU } from "@/lib/random";
import { S } from "../state";
import { useStudioEnv } from "./Studio";

type V3 = [number, number, number];
type MatKey = "gold" | "silver" | "white" | "titanium" | "dark" | "cells" | "panelBack" | "bell" | "radiator" | "glass" | "core" | "kapton";

const Y = new THREE.Vector3(0, 1, 0);

/** Bakes a transform into a geometry so every part can be merged per material. */
function place(geo: THREE.BufferGeometry, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
  return geo.applyMatrix4(m);
}
/** A round rod from a to b. */
function rod(a: V3, b: V3, r: number, seg = 6) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  const m = new THREE.Matrix4().compose(va.add(vb).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), new THREE.Vector3(1, 1, 1));
  return g.applyMatrix4(m);
}
/** Flat-normal, non-indexed copy so faceted parts and smooth parts can share a merge. */
const flat = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };
const loose = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

/** Builds the probe at the same dimensions as the particle version in lib/probe.ts. */
function buildParts() {
  const P: Partial<Record<MatKey, THREE.BufferGeometry[]>> = {};
  const edges: THREE.BufferGeometry[] = [];
  const add = (k: MatKey, g: THREE.BufferGeometry, edge = false) => {
    (P[k] ??= []).push(g);
    if (edge) edges.push(new THREE.EdgesGeometry(g, 30));
  };

  // ── Bus: hexagonal prism wrapped in gold MLI, with silver decks, radiators and thruster pods
  add("gold", flat(place(new THREE.CylinderGeometry(0.75, 0.75, 1.2, 6, 1), [0, 0, 0], [0, Math.PI / 2, 0])), true);
  for (const y of [0.615, -0.615]) add("silver", flat(place(new THREE.CylinderGeometry(0.79, 0.79, 0.035, 6), [0, y, 0], [0, Math.PI / 2, 0])), true);
  // taped MLI seams around the bus
  for (const y of [-0.3, 0.05, 0.38]) add("kapton", flat(place(new THREE.CylinderGeometry(0.757, 0.757, 0.018, 6), [0, y, 0], [0, Math.PI / 2, 0])));
  // radiator panels on the four side faces facing ±x
  for (const a of [30, 150, 210, 330]) {
    const r = (a * Math.PI) / 180, c = 0.656;
    add("radiator", place(new THREE.BoxGeometry(0.015, 0.78, 0.5), [Math.cos(r) * c, -0.05, Math.sin(r) * c], [0, -r, 0]));
  }
  // star trackers on the +z face, dark baffles angled out
  for (const x of [-0.2, 0.2]) {
    add("titanium", flat(place(new THREE.BoxGeometry(0.15, 0.15, 0.1), [x, 0.36, 0.69])));
    add("dark", place(new THREE.CylinderGeometry(0.075, 0.05, 0.13, 16, 1, true), [x, 0.4, 0.79], [Math.PI / 2 - 0.35, 0, x]));
  }
  // RCS thruster quads at 4 corners
  for (let k = 0; k < 4; k++) {
    const ca = (k / 4) * TAU + TAU / 12, cx = Math.cos(ca) * 0.7, cz = Math.sin(ca) * 0.7;
    add("titanium", flat(place(new THREE.BoxGeometry(0.12, 0.12, 0.12), [cx, 0.5, cz], [0, -ca, 0])));
    add("dark", place(new THREE.CylinderGeometry(0.018, 0.04, 0.09, 10, 1, true), [cx, 0.6, cz]));
    add("dark", place(new THREE.CylinderGeometry(0.04, 0.018, 0.09, 10, 1, true), [cx, 0.4, cz]));
    add("dark", place(new THREE.CylinderGeometry(0.018, 0.04, 0.09, 10, 1, true), [cx + Math.cos(ca) * 0.1, 0.5, cz + Math.sin(ca) * 0.1], [0, -ca, -Math.PI / 2]));
  }

  // ── Solar arrays: yoke + four hinged panels per wing, cells on the sun side
  for (const side of [1, -1]) {
    for (const z of [-0.28, 0.28]) add("titanium", rod([0.7 * side, 0, z], [1.15 * side, 0, z * 0.2], 0.022));
    add("titanium", rod([0.7 * side, -0.035, 0], [4.4 * side, -0.035, 0], 0.018));
    add("dark", place(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12), [0.78 * side, 0, 0], [0, 0, Math.PI / 2]));
    for (let i = 0; i < 4; i++) {
      const cx = (1.15 + 0.38 + i * 0.82) * side;
      add("panelBack", place(new THREE.BoxGeometry(0.76, 0.03, 1.2), [cx, 0, 0]), true);
      add("cells", place(new THREE.PlaneGeometry(0.73, 1.17), [cx, 0.0162, 0], [-Math.PI / 2, 0, 0]));
      if (i < 3) for (const z of [-0.45, 0.45]) add("dark", place(new THREE.BoxGeometry(0.06, 0.04, 0.08), [cx + 0.41 * side, 0, z]));
    }
  }

  // ── High-gain antenna: mast, parabolic dish with back ribs, rim, three struts, feed horn and sub-reflector
  const base = 0.78, k = 0.28, rim = 1.4, prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) { const r = (i / 24) * rim; prof.push(new THREE.Vector2(r, r * r * k)); }
  add("white", place(new THREE.LatheGeometry(prof, 64), [0, base, 0]), true);
  add("titanium", place(new THREE.TorusGeometry(rim, 0.022, 6, 96), [0, base + rim * rim * k, 0], [Math.PI / 2, 0, 0]));
  add("titanium", place(new THREE.CylinderGeometry(0.11, 0.16, 0.2, 16), [0, 0.69, 0]));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, pts: V3[] = [];
    for (let j = 0; j <= 6; j++) { const r = 0.12 + (j / 6) * (rim - 0.14); pts.push([Math.cos(a) * r, base + r * r * k - 0.03, Math.sin(a) * r]); }
    for (let j = 0; j < 6; j++) add("titanium", rod(pts[j], pts[j + 1], 0.012, 4));
  }
  const feedY = base + 0.95;
  for (let s = 0; s < 3; s++) {
    const sa = (s / 3) * TAU + 0.5, rr = 1.3;
    add("titanium", rod([Math.cos(sa) * rr, base + rr * rr * k, Math.sin(sa) * rr], [0, feedY - 0.02, 0], 0.016));
  }
  add("silver", place(new THREE.CylinderGeometry(0.1, 0.045, 0.16, 20, 1, true), [0, feedY + 0.06, 0]));
  add("white", place(new THREE.SphereGeometry(0.13, 24, 8, 0, TAU, 0, Math.PI / 2.6), [0, feedY + 0.22, 0], [Math.PI, 0, 0]));

  // ── Propulsion: combustion chamber + heat-tinted bell
  add("dark", place(new THREE.CylinderGeometry(0.16, 0.13, 0.16, 20), [0, -0.69, 0]));
  const bell: THREE.Vector2[] = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20; bell.push(new THREE.Vector2(0.12 + 0.36 * Math.pow(t, 1.6), -0.62 - t * 0.85)); }
  add("bell", new THREE.LatheGeometry(bell, 48), true);
  add("titanium", place(new THREE.TorusGeometry(0.48, 0.014, 6, 64), [0, -1.47, 0], [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; add("titanium", rod([Math.cos(a) * 0.55, -0.6, Math.sin(a) * 0.55], [Math.cos(a) * 0.15, -0.8, Math.sin(a) * 0.15], 0.014)); }

  // ── Instrument boom: triangular truss to a sensor head, plus a side-mounted telescope
  const z0 = -0.72, z1 = -2.85, ys = 0.3, tr = 0.09;
  const corner = (i: number, z: number): V3 => { const a = (i / 3) * TAU + 0.5; return [Math.cos(a) * tr, ys + Math.sin(a) * tr, z]; };
  for (let i = 0; i < 3; i++) add("titanium", rod(corner(i, z0), corner(i, z1), 0.011, 5));
  for (let s = 0; s < 12; s++) {
    const za = z0 + ((z1 - z0) * s) / 12, zb = z0 + ((z1 - z0) * (s + 1)) / 12;
    for (let j = 0; j < 3; j++) add("titanium", rod(corner(j, za), corner((j + 1) % 3, zb), 0.006, 4));
  }
  add("gold", flat(place(new THREE.BoxGeometry(0.4, 0.4, 0.2), [0, ys, z1 - 0.1])), true);
  add("dark", place(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 24), [0, ys, z1 - 0.23], [Math.PI / 2, 0, 0]));
  add("glass", place(new THREE.CircleGeometry(0.1, 24), [0, ys, z1 - 0.272], [0, Math.PI, 0]));
  add("white", flat(place(new THREE.BoxGeometry(0.44, 0.02, 0.3), [0, ys + 0.23, z1 - 0.18])));
  // telescope on the -x side, below the wing root
  add("white", place(new THREE.CylinderGeometry(0.16, 0.16, 0.55, 28, 1, true), [-0.975, -0.2, 0.25], [0, 0, Math.PI / 2]), true);
  add("dark", place(new THREE.CylinderGeometry(0.15, 0.15, 0.54, 28, 1, true), [-0.975, -0.2, 0.25], [0, 0, Math.PI / 2]));
  add("glass", place(new THREE.CircleGeometry(0.12, 28), [-1.17, -0.2, 0.25], [0, -Math.PI / 2, 0]));
  add("titanium", place(new THREE.TorusGeometry(0.16, 0.014, 6, 32), [-1.25, -0.2, 0.25], [0, Math.PI / 2, 0]));

  // ── RTG: strut, finned cylinder, glowing core between the fins
  const cz = 2.05, cy = -0.3;
  add("titanium", rod([0, -0.2, 0.72], [0, cy, cz - 0.42], 0.03));
  add("titanium", rod([0.2, -0.45, 0.66], [0, cy, cz - 0.42], 0.018));
  add("titanium", rod([-0.2, -0.45, 0.66], [0, cy, cz - 0.42], 0.018));
  add("dark", place(new THREE.CylinderGeometry(0.2, 0.2, 0.8, 32), [0, cy, cz], [Math.PI / 2, 0, 0]), true);
  for (let f = 0; f < 8; f++) {
    const fa = (f / 8) * TAU;
    add("dark", flat(place(new THREE.BoxGeometry(0.26, 0.018, 0.74), [Math.cos(fa) * 0.33, cy + Math.sin(fa) * 0.33, cz], [0, 0, fa])));
  }
  for (const z of [cz - 0.3, cz, cz + 0.3]) add("core", place(new THREE.TorusGeometry(0.203, 0.012, 6, 48), [0, cy, z]));
  for (const z of [cz - 0.41, cz + 0.41]) add("titanium", place(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 32), [0, cy, z], [Math.PI / 2, 0, 0]));

  const merged = Object.fromEntries(
    Object.entries(P).map(([key, list]) => [key, mergeGeometries(list!.map(loose), false)]),
  ) as Record<MatKey, THREE.BufferGeometry>;
  const edgeGeo = mergeGeometries(edges, false);
  return { merged, edgeGeo };
}

function buildMaterials() {
  const foil = foilNormalTexture();
  const cells = solarCellTexture();
  const common = { transparent: false, side: THREE.FrontSide } as const;
  const m: Record<MatKey, THREE.MeshStandardMaterial | THREE.MeshBasicMaterial> = {
    gold: new THREE.MeshPhysicalMaterial({ ...common, color: 0xf2b84b, metalness: 1, roughness: 0.24, normalMap: foil, normalScale: new THREE.Vector2(0.85, 0.85), envMapIntensity: 1.25, flatShading: true }),
    silver: new THREE.MeshPhysicalMaterial({ ...common, color: 0xcfd3d8, metalness: 1, roughness: 0.22, normalMap: foil, normalScale: new THREE.Vector2(0.4, 0.4), envMapIntensity: 1.2 }),
    kapton: new THREE.MeshStandardMaterial({ ...common, color: 0x8a5a1c, metalness: 0.6, roughness: 0.45 }),
    white: new THREE.MeshPhysicalMaterial({ ...common, color: 0xe9e7e0, metalness: 0, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, side: THREE.DoubleSide }),
    titanium: new THREE.MeshStandardMaterial({ ...common, color: 0xa3a9b0, metalness: 1, roughness: 0.32, envMapIntensity: 1.1 }),
    dark: new THREE.MeshStandardMaterial({ ...common, color: 0x2b3035, metalness: 0.85, roughness: 0.4, side: THREE.DoubleSide }),
    cells: new THREE.MeshPhysicalMaterial({ ...common, map: cells, color: 0xffffff, metalness: 0.35, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.6 }),
    panelBack: new THREE.MeshStandardMaterial({ ...common, color: 0xd8d6cf, metalness: 0.2, roughness: 0.6 }),
    bell: new THREE.MeshStandardMaterial({ ...common, map: heatTintTexture(), metalness: 1, roughness: 0.28, side: THREE.DoubleSide, envMapIntensity: 1.3 }),
    radiator: new THREE.MeshStandardMaterial({ ...common, map: radiatorTexture(), metalness: 0.1, roughness: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({ ...common, color: 0x05070c, metalness: 0, roughness: 0.04, clearcoat: 1, envMapIntensity: 2 }),
    core: new THREE.MeshBasicMaterial({ ...common, color: new THREE.Color(0.35, 0.6, 1.6) }),
  };
  return m;
}

/**
 * The finished probe as a detailed solid model: what you see in orbit and on the dive in.
 * As the Build act starts it hands over to a signal-blue blueprint, then to the particles.
 */
export default function ProbeModel() {
  const group = useRef<THREE.Group>(null);
  const { merged, edgeGeo } = useMemo(buildParts, []);
  const mats = useMemo(buildMaterials, []);
  const edgeMat = useMemo(() => new THREE.LineBasicMaterial({ color: BRAND.signal, transparent: true, opacity: 0, depthWrite: false }), []);
  const keys = Object.keys(merged) as MatKey[];
  useStudioEnv(useMemo(() => Object.values(mats).filter((m): m is THREE.MeshStandardMaterial => m instanceof THREE.MeshStandardMaterial), [mats]));

  useEffect(() => () => {
    Object.values(merged).forEach((g) => g.dispose()); edgeGeo.dispose();
    Object.values(mats).forEach((m) => { m.map?.dispose(); if (m instanceof THREE.MeshStandardMaterial) m.normalMap?.dispose(); m.dispose(); });
    edgeMat.dispose();
  }, [merged, edgeGeo, mats, edgeMat]);

  useFrame(() => {
    const b = S.build;
    const solid = 1 - Math.min(1, b / 0.12);
    const blueprint = Math.min(1, b / 0.06) * (1 - Math.min(1, Math.max(0, (b - 0.7) / 0.3)));
    for (const m of Object.values(mats)) {
      m.opacity = solid;
      m.transparent = solid < 0.999;
      m.depthWrite = solid > 0.5;
      m.visible = solid > 0.01;
    }
    edgeMat.opacity = blueprint * 0.7;
    if (group.current) { group.current.visible = solid > 0.01 || blueprint > 0.01; group.current.rotation.y = -S.orbitT * 0.5 * (1 - S.zoom); }
  });

  return (
    <group ref={group}>
      {keys.map((k) => <mesh key={k} geometry={merged[k]} material={mats[k]} />)}
      <lineSegments geometry={edgeGeo} material={edgeMat} />
    </group>
  );
}
