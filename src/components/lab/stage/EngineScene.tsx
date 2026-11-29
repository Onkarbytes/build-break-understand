"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { prefersReduced } from "./Stage";
import { glowTexture, PartMeshes, useProbePart } from "./useProbePart";

/* Projects: the probe's engine bolted to a horizontal test stand. Hold to fire. */

const NOISE = /* glsl */ `
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
`;

function plumeMaterial(core: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uTh: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vFres;
      void main(){
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 nrm = normalize(mat3(modelMatrix) * normal);
        vFres = abs(dot(nrm, normalize(cameraPosition - wp.xyz)));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uT, uTh; varying vec2 vUv; varying float vFres;
      ${NOISE}
      void main(){
        float s = 1.0 - vUv.y;                       // 0 at the nozzle, 1 at the far end
        float fall = pow(1.0 - s, ${core ? "2.4" : "1.6"}) * smoothstep(0.0, 0.04, s);
        float turb = n(vec2(vUv.x * 18.0, s * 7.0 - uT * 14.0)) * 0.6 + n(vec2(vUv.x * 41.0, s * 19.0 - uT * 31.0)) * 0.4;
        float diamonds = pow(max(0.0, cos(s * 34.0 - 0.6)), 10.0) * exp(-s * 4.0);
        float body = ${core ? "pow(vFres, 1.5)" : "mix(pow(vFres, 0.8) * 0.75, 1.0 - vFres, 0.35)"};
        float a = ${core ? "0.8" : "0.42"} * (uTh * fall * body * (0.55 + 0.7 * turb) + uTh * diamonds * ${core ? "0.9" : "0.0"});
        vec3 hot = vec3(1.4, 1.6, 2.2), mid = vec3(0.25, 0.55, 2.0), far = vec3(0.35, 0.2, 0.9);
        vec3 col = mix(hot, mid, smoothstep(0.0, 0.35, s));
        col = mix(col, far, smoothstep(0.4, 1.0, s));
        gl_FragColor = vec4(col * a, 1.0);
      }`,
  });
}

const SPARKS = 420;

function Engine({ throttle }: { throttle: { current: number } }) {
  const part = useProbePart(["propulsion"]);
  const rig = useRef<THREE.Group>(null);
  const plume = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const glow = useRef<THREE.Sprite>(null);
  const heat = useRef(0);
  const { size } = useThree();
  const portrait = size.width < size.height * 1.1;
  const outer = useMemo(() => plumeMaterial(false), []);
  const inner = useMemo(() => plumeMaterial(true), []);
  const glowMat = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0.8, 1.1, 2.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }), []);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x23272b, metalness: 0.8, roughness: 0.45 }), []);
  const floor = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x15181b, metalness: 0.2, roughness: 0.75 }), []);
  const sparks = useMemo(() => {
    const pos = new Float32Array(SPARKS * 3), vel = new Float32Array(SPARKS * 3), life = new Float32Array(SPARKS).fill(-1);
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.035, color: new THREE.Color(1.2, 1.5, 2.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, map: glowTexture() });
    return { pos, vel, life, geo, mat };
  }, []);
  useEffect(() => () => { outer.dispose(); inner.dispose(); glowMat.dispose(); steel.dispose(); floor.dispose(); sparks.geo.dispose(); sparks.mat.dispose(); }, [outer, inner, glowMat, steel, floor, sparks]);

  useFrame(({ clock }, dt) => {
    // reduced motion: the plume still lights and glows with the throttle, but it holds still (no turbulence),
    // the light doesn't flicker, the rig doesn't shake and no sparks fly
    const th = throttle.current, red = prefersReduced(), t = red ? 0 : clock.elapsedTime;
    heat.current += ((th > 0.05 ? 1 : 0) * th - heat.current) * Math.min(1, dt * (th > heat.current ? 0.6 : 0.25));
    for (const m of [outer, inner]) { m.uniforms.uT.value = t; m.uniforms.uTh.value = th; }
    if (plume.current) { plume.current.scale.set(0.7 + th * 0.3, 0.25 + th * 0.75, 0.7 + th * 0.3); plume.current.visible = th > 0.01; }
    if (light.current) light.current.intensity = th * 40 * (red ? 1 : 0.85 + Math.random() * 0.3);
    if (glow.current) { const s = 0.2 + th * 1.1; glow.current.scale.set(s, s, 1); glowMat.opacity = Math.min(0.8, th); }
    const bell = part.mats.bell as THREE.MeshStandardMaterial;
    bell.emissive.setRGB(1.0, 0.32, 0.08); bell.emissiveIntensity = heat.current * 0.9;
    if (rig.current) { const k = red ? 0 : th * th * 0.012; rig.current.position.set((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, 0); }

    // sparks: born at the exit, thrown downstream with spread, fade out
    const { pos, vel, life } = sparks, born = red ? 0 : Math.floor(th * 9);
    let made = 0;
    for (let i = 0; i < SPARKS; i++) {
      if (life[i] < 0) {
        if (made < born) {
          made++; life[i] = 0.6 + Math.random() * 0.6;
          const a = Math.random() * Math.PI * 2, r = Math.random() * 0.35;
          pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = -1.5; pos[i * 3 + 2] = Math.sin(a) * r;
          const sp = 4 + Math.random() * 5;
          vel[i * 3] = Math.cos(a) * r * 2.2 + (Math.random() - 0.5); vel[i * 3 + 1] = -sp; vel[i * 3 + 2] = Math.sin(a) * r * 2.2 + (Math.random() - 0.5);
        } else { pos[i * 3 + 1] = 999; continue; }
      }
      life[i] -= dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      vel[i * 3 + 1] *= 0.985;
    }
    sparks.geo.attributes.position.needsUpdate = true;
  });

  return (
    <group position={[portrait ? 1.3 : 0, 0, 0]}><group ref={rig}>
      {/* engine on its side, nozzle pointing right; local -y is downstream */}
      <group rotation={[0, -0.14, Math.PI / 2]} position={[-1.5, 0, 0]}>
        <group position={[0, 1.0, 0]}>
          <PartMeshes part={part} edges={false} />
          {/* thrust bulkhead and mounting ring */}
          <mesh position={[0, -0.53, 0]} material={steel}><boxGeometry args={[1.25, 0.08, 1.25]} /></mesh>
          <mesh position={[0, -0.6, 0]} rotation={[Math.PI / 2, 0, 0]} material={steel}><torusGeometry args={[0.55, 0.035, 8, 48]} /></mesh>
          <group ref={plume} position={[0, -1.47, 0]}>
            <mesh position={[0, -2.6, 0]} material={outer}><cylinderGeometry args={[0.44, 1.15, 5.2, 48, 1, true]} /></mesh>
            <mesh position={[0, -1.4, 0]} material={inner}><cylinderGeometry args={[0.34, 0.12, 2.8, 32, 1, true]} /></mesh>
          </group>
          <sprite ref={glow} position={[0, -1.5, 0]} material={glowMat} />
          <pointLight ref={light} position={[0, -1.9, 0]} color="#8fb4ff" distance={7} decay={1.6} intensity={0} />
          <points geometry={sparks.geo} material={sparks.mat} frustumCulled={false} />
        </group>
      </group>
      {/* stand: pedestal under the bulkhead, and a floor that catches the light */}
      <mesh position={[-2.05, -0.62, -0.07]} rotation={[0, -0.14, 0]} material={steel}><boxGeometry args={[0.35, 0.5, 1.3]} /></mesh>
      <mesh position={[0, -0.88, 0]} rotation={[-Math.PI / 2, 0, 0]} material={floor}><planeGeometry args={[30, 12]} /></mesh>
      <gridHelper args={[30, 60, 0x1f6bff, 0x1f2a3a]} position={[0, -0.875, 0]} />
    </group></group>
  );
}

export default function EngineScene({ throttle }: { throttle: { current: number } }) {
  return (
    <Stage label="The probe's engine on a horizontal test stand. Holding the fire button lights a blue plume." camera={[0.2, 0.6, 5.2]} fov={34} bloom={0.9} parallax={0.25}
      fit={(a) => (a < 1.1 ? Math.max(5.2, 1.5 / (Math.tan((17 * Math.PI) / 180) * a)) : 5.2)}>
      <Engine throttle={throttle} />
    </Stage>
  );
}
