"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { BRAND } from "@/lib/brand";
import { buildProbeMaterials, buildProbeParts, type MatKey, type PartKey } from "@/lib/probeParts";
import { useEnvOn } from "./Stage";

/** One module of the solid probe (same geometry and materials as the landing), plus its blueprint edges. */
export function useProbePart(only: PartKey[]) {
  const key = only.join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { merged, edgeGeo } = useMemo(() => buildProbeParts(only), [key]);
  const mats = useMemo(buildProbeMaterials, []);
  const edgeMat = useMemo(() => new THREE.LineBasicMaterial({ color: BRAND.signal, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  useEnvOn(useMemo(() => Object.values(mats), [mats]));
  useEffect(() => () => {
    Object.values(merged).forEach((g) => g.dispose()); edgeGeo.dispose();
    Object.values(mats).forEach((m) => { m.map?.dispose(); if (m instanceof THREE.MeshStandardMaterial) m.normalMap?.dispose(); m.dispose(); });
    edgeMat.dispose();
  }, [merged, edgeGeo, mats, edgeMat]);
  const keys = Object.keys(merged) as MatKey[];
  return { merged, edgeGeo, mats, edgeMat, keys };
}

/** Renders a module from useProbePart. */
export function PartMeshes({ part, edges = true }: { part: ReturnType<typeof useProbePart>; edges?: boolean }) {
  return (
    <>
      {part.keys.map((k) => <mesh key={k} geometry={part.merged[k]} material={part.mats[k]} />)}
      {edges && <lineSegments geometry={part.edgeGeo} material={part.edgeMat} />}
    </>
  );
}

/** Soft additive glow sprite texture (radial falloff), drawn once. */
let glowTex: THREE.Texture | null = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!, grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.25, "rgba(255,255,255,.45)"); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
