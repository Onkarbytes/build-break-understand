"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { smooth, clamp01 } from "@/lib/random";
import { S } from "../state";

/** A soft radial sprite: hot core, warm halo, long faint falloff. */
function glowTexture(stops: [number, string][]) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!, grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, col] of stops) grad.addColorStop(at, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The rising sun for the opening shot: a disc with a warm halo and a faint horizontal streak, parked
 * at "infinity" along the sun direction (it rides with the camera). The planet and clouds still occlude
 * it. Only drawn while the camera is low; it fades out as the shot pulls back.
 */
export default function IntroSun() {
  const { camera } = useThree();
  const disc = useRef<THREE.Sprite>(null);
  const streak = useRef<THREE.Sprite>(null);
  const tex = useMemo(() => ({
    disc: glowTexture([[0, "rgba(255,252,240,1)"], [0.07, "rgba(255,244,220,1)"], [0.11, "rgba(255,214,160,0.6)"], [0.26, "rgba(255,168,104,0.2)"], [0.6, "rgba(255,132,86,0.05)"], [1, "rgba(255,120,80,0)"]]),
    streak: glowTexture([[0, "rgba(255,226,190,0.9)"], [0.3, "rgba(255,190,140,0.25)"], [1, "rgba(255,170,120,0)"]]),
  }), []);
  useEffect(() => () => { tex.disc.dispose(); tex.streak.dispose(); }, [tex]);
  const p = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const on = S.introOn && S.intro < 0.75;
    const k = on ? 1 - smooth(clamp01((S.intro - 0.32) / 0.4)) : 0;
    // drawn (at zero opacity) under the preloader too, so its shaders compile before the shot starts
    for (const s of [disc.current, streak.current]) if (s) s.visible = k > 0.001 || !S.booted;
    if (k <= 0.001) { for (const s of [disc.current, streak.current]) if (s) (s.material as THREE.SpriteMaterial).opacity = 0; return; }
    p.copy(camera.position).addScaledVector(S.sunDir, 900);
    if (disc.current) { disc.current.position.copy(p); (disc.current.material as THREE.SpriteMaterial).opacity = k; }
    if (streak.current) { streak.current.position.copy(p); (streak.current.material as THREE.SpriteMaterial).opacity = 0.35 * k; }
  });

  return (
    <>
      <sprite ref={disc} scale={[420, 420, 1]} renderOrder={-1} frustumCulled={false}>
        <spriteMaterial map={tex.disc} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
      </sprite>
      <sprite ref={streak} scale={[900, 10, 1]} renderOrder={-1} frustumCulled={false}>
        <spriteMaterial map={tex.streak} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
      </sprite>
    </>
  );
}
