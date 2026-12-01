"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BRAND } from "@/lib/brand";
import { buildProbeMaterials, buildProbeParts, type MatKey } from "@/lib/probeParts";
import { S } from "../state";
import { useStudioEnv } from "./Studio";

/**
 * The finished probe as a detailed solid model: what you see in orbit and on the dive in.
 * As the Build act starts it hands over to a signal-blue blueprint, then to the particles.
 */
export default function ProbeModel() {
  const group = useRef<THREE.Group>(null);
  const { merged, edgeGeo } = useMemo(() => buildProbeParts(), []);
  const mats = useMemo(buildProbeMaterials, []);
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
