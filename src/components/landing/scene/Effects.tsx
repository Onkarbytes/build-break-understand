"use client";

import { useFrame } from "@react-three/fiber";
import { Bloom, ChromaticAberration, EffectComposer, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode, type ChromaticAberrationEffect } from "postprocessing";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { S } from "../state";

/**
 * Cinematic finish (full tier only): SMAA, bloom on bright cores, vignette, a chromatic jolt on impact, then
 * ACES tone mapping. (Grain was dropped: it sparkled on white surfaces.)
 * - SMAA: the canvas has no MSAA (the composer renders into its own target) so edges aliased; SMAA is the
 *   cheap fix on an integrated GPU.
 * - ToneMapping: the composer switches the renderer's tone mapping off, so without this effect the full tier
 *   clipped highlights while the lite tier (no composer) got R3F's ACES. Now both tiers grade the same.
 */
export default function Effects() {
  const ca = useRef<ChromaticAberrationEffect>(null);
  const offset = useMemo(() => new THREE.Vector2(0, 0), []);

  useFrame((_, dt) => {
    S.impact = Math.max(0, S.impact - Math.min(dt, 1 / 30) * 1.6);
    const k = S.impact * S.impact * 0.012;
    offset.set(k, k * 0.6);
    if (ca.current) ca.current.offset = offset;
  });

  return (
    <EffectComposer multisampling={0}>
      <SMAA />
      <Bloom mipmapBlur luminanceThreshold={0.62} luminanceSmoothing={0.2} intensity={0.75} radius={0.7} />
      <ChromaticAberration ref={ca} offset={offset} radialModulation={false} modulationOffset={0} />
      <Vignette eskil={false} offset={0.22} darkness={0.62} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
