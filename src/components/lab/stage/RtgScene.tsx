"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { PTR, prefersReduced } from "./Stage";
import { glowTexture, PartMeshes, useProbePart } from "./useProbePart";

/* Prometheus: the RTG power core. It warms as the cursor gets close: the core brightens and heat sheds off the fins. */

/** 0..1, read by the DOM readout. */
export const HEAT = { v: 0 };

const MOTES = 260;

function Rtg() {
  const part = useProbePart(["rtg"]);
  const spin = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const heat = useRef(0);
  const motes = useMemo(() => {
    const pos = new Float32Array(MOTES * 3), seed = new Float32Array(MOTES * 4);
    for (let i = 0; i < MOTES; i++) { seed[i * 4] = Math.random() * Math.PI * 2; seed[i * 4 + 1] = (Math.random() - 0.5) * 0.8; seed[i * 4 + 2] = Math.random(); seed[i * 4 + 3] = 0.4 + Math.random() * 0.8; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.022, map: glowTexture(), color: new THREE.Color(0.6, 1.0, 2.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
    return { pos, seed, geo, mat };
  }, []);
  useEffect(() => () => { motes.geo.dispose(); motes.mat.dispose(); }, [motes]);

  useFrame(({ clock }, dt) => {
    const red = prefersReduced(), t = clock.elapsedTime;
    const near = PTR.over ? Math.max(0, 1 - Math.hypot(PTR.sx * 1.2, PTR.sy) / 1.15) : 0;
    heat.current += (near - heat.current) * Math.min(1, dt * (near > heat.current ? 1.8 : 0.7));
    const h = heat.current; HEAT.v = h;
    if (spin.current) spin.current.rotation.z += dt * (red ? 0 : 0.12 + h * 0.5);
    const core = part.mats.core as THREE.MeshBasicMaterial;
    core.color.setRGB(0.35 + h * 1.4, 0.6 + h * 1.6, 1.6 + h * 2.6);
    const dark = part.mats.dark as THREE.MeshStandardMaterial;
    dark.color.setHex(0x22262b); dark.roughness = 0.5; dark.metalness = 0.45; dark.envMapIntensity = 0.5;
    dark.emissive.setRGB(0.05, 0.16, 0.55); dark.emissiveIntensity = 0.02 + h * 0.14;
    if (light.current) light.current.intensity = 4 + h * 26 + Math.sin(t * 9) * h * 2;

    // heat motes: shed radially off the fins and drift away, faster and denser when hot
    const { pos, seed } = motes;
    for (let i = 0; i < MOTES; i++) {
      const a = seed[i * 4], z = seed[i * 4 + 1], sp = seed[i * 4 + 3];
      const life = (seed[i * 4 + 2] + t * (red ? 0 : 0.08 + h * 0.35) * sp) % 1;
      const r = 0.47 + life * (0.16 + h * 0.3);
      const aa = a + life * 0.6;
      pos[i * 3] = Math.cos(aa) * r; pos[i * 3 + 1] = Math.sin(aa) * r; pos[i * 3 + 2] = z + Math.sin(life * 6 + a) * 0.05;
    }
    motes.geo.attributes.position.needsUpdate = true;
    motes.mat.opacity = (0.1 + h * 0.6) * 0.9;
  });

  return (
    <group rotation={[0.3, -1.12, 0]}>
      {/* the RTG's axis is z in the model; spin it about that axis */}
      <group ref={spin}>
        <group position={[0, 0.3, -2.05]}><PartMeshes part={part} /></group>
      </group>
      <points geometry={motes.geo} material={motes.mat} frustumCulled={false} />
      <pointLight ref={light} color="#6fa2ff" distance={4} decay={1.5} intensity={4} />
    </group>
  );
}

export default function RtgScene() {
  return (
    <Stage label="The probe's RTG power core: a finned cylinder with a blue glow that brightens as the cursor gets close." camera={[0, 0.2, 3.4]} fov={34} bloom={1.15} parallax={0.25}>
      <Rtg />
    </Stage>
  );
}
