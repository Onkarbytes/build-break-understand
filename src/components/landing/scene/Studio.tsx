"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { ORBIT_U, ORBIT_V } from "@/lib/planet";

const W = ORBIT_U.clone().cross(ORBIT_V);
const at = (u: number, v: number, w: number, d: number): [number, number, number] => {
  const p = ORBIT_U.clone().multiplyScalar(u).addScaledVector(ORBIT_V, v).addScaledVector(W, w).normalize().multiplyScalar(d);
  return [p.x, p.y, p.z];
};

/**
 * Procedural reflection environment, rendered once on the GPU (nothing downloaded).
 * Panels sit where the real light comes from on the dive: a warm sun on the left,
 * blue earthshine from the planet below, a cool rim behind, and a soft sky strip above.
 * Scene-wide intensity is 0 so the planet's night side stays dark; materials that should
 * reflect it opt in with useStudioEnv.
 */
export default function Studio() {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={0}>
      <color attach="background" args={["#0b0f17"]} />
      {/* big soft boxes all round so metal always has something to reflect */}
      <Lightformer form="rect" color="#fff4e6" intensity={2.2} position={[-4, 3, 12]} scale={[14, 7, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#cfe0ff" intensity={0.9} position={[10, 1, 6]} scale={[6, 10, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#ffe0b8" intensity={0.8} position={[-10, -2, -6]} scale={[8, 8, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#fff1dc" intensity={9} position={at(-0.8, 0.35, 0.35, 12)} scale={[7, 7, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#2f7bff" intensity={2.4} position={at(0, -1, 0.15, 12)} scale={[26, 26, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#9cc2ff" intensity={2.2} position={at(0.9, 0.2, -0.6, 12)} scale={[4, 14, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#ffffff" intensity={1.1} position={at(0, 1, 0, 12)} scale={[18, 3, 1]} target={[0, 0, 0]} />
      <Lightformer form="ring" color="#ffd7a8" intensity={1.4} position={at(-0.2, 0.4, 1, 12)} scale={3} target={[0, 0, 0]} />
    </Environment>
  );
}

/** Points the given materials at the studio environment once it exists, so their own envMapIntensity applies. */
export function useStudioEnv(mats: THREE.MeshStandardMaterial[]) {
  useFrame(({ scene }) => {
    const env = scene.environment;
    if (!env) return;
    for (const m of mats) if (m.envMap !== env) { m.envMap = env; m.needsUpdate = true; }
  });
}
