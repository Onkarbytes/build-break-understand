"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { PTR, prefersReduced } from "./Stage";
import { glowTexture, PartMeshes, useProbePart } from "./useProbePart";

/* Research: the instrument boom's sensor head reading out a live trace you tune with the cursor. */

/** Shared tuning, written by the scene, read by the DOM readout. */
export const TUNE = { f: 3, a: 0.45 };

function traceMaterial(width: number, core: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uF: { value: 3 }, uA: { value: 0.45 }, uW: { value: width } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `
      uniform float uT, uF, uA, uW; varying vec2 vUv;
      float wave(float x){
        float env = smoothstep(0.0, 0.12, x) ;
        return env * uA * (sin(x * uF * 6.2831 - uT * 2.4) * 0.8 + sin(x * uF * 15.7 + uT * 1.3) * 0.2 * uA);
      }
      void main(){
        vUv = uv;
        float x = uv.x, e = 0.002;
        float y = wave(x);
        // offset across the curve's normal so the line keeps its width on steep slopes
        vec2 tng = normalize(vec2(6.0 * e, wave(x + e) - wave(x - e)));
        vec2 nrm = vec2(-tng.y, tng.x);
        vec3 p = vec3(position.x, y, 0.0) + vec3(nrm * (uv.y - 0.5) * uW, 0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uT; varying vec2 vUv;
      void main(){
        float d = abs(vUv.y - 0.5) * 2.0;
        float prof = ${core ? "smoothstep(1.0, 0.2, d)" : "pow(1.0 - d, 2.2) * 0.45"};
        float fade = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float pulse = exp(-pow((vUv.x - fract(uT * 0.18)) * 9.0, 2.0)) * 1.6;
        vec3 col = mix(vec3(0.25, 0.55, 2.0), vec3(1.3, 1.6, 2.4), ${core ? "0.55" : "0.0"} + pulse * 0.4);
        gl_FragColor = vec4(col * prof * fade * (1.0 + pulse), 1.0);
      }`,
  });
}

function Boom() {
  const part = useProbePart(["boom"]);
  const head = useRef<THREE.Group>(null);
  const core = useMemo(() => traceMaterial(0.03, true), []);
  const halo = useMemo(() => traceMaterial(0.42, false), []);
  const cone = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uT: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float uT; varying vec2 vUv; void main(){ float s = 1.0 - vUv.y; float a = s * 0.16 * (0.7 + 0.3 * sin(vUv.x * 60.0 + uT * 3.0)); gl_FragColor = vec4(vec3(0.3, 0.6, 2.0) * a, 1.0); }",
  }), []);
  const lens = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0.6, 1.0, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }), []);
  useEffect(() => () => { core.dispose(); halo.dispose(); cone.dispose(); lens.dispose(); }, [core, halo, cone, lens]);
  const tune = useRef({ f: 3, a: 0.45 });
  const { size } = useThree();
  const portrait = size.width < size.height * 1.1;

  useFrame(({ clock }, dt) => {
    const red = prefersReduced();
    const t = red ? 0 : clock.elapsedTime;
    // cursor across the page: left/right sets frequency, up/down sets amplitude
    const wantF = 1.2 + (PTR.x * 0.5 + 0.5) * 6.5, wantA = 0.12 + (PTR.y * 0.5 + 0.5) * 0.7;
    tune.current.f += (wantF - tune.current.f) * Math.min(1, dt * 3);
    tune.current.a += (wantA - tune.current.a) * Math.min(1, dt * 3);
    TUNE.f = tune.current.f; TUNE.a = tune.current.a;
    for (const m of [core, halo]) { m.uniforms.uT.value = t; m.uniforms.uF.value = tune.current.f; m.uniforms.uA.value = tune.current.a; }
    cone.uniforms.uT.value = t;
    if (head.current) head.current.rotation.y = -Math.PI / 2 - 0.3 + PTR.x * 0.06;
  });

  return (
    <group position={[portrait ? -0.9 : -1.7, 0, 0]}>
      {/* boom along z in the model; turned so the sensor looks to the right */}
      <group ref={head}>
        <group position={[0, -0.3, 2.95]}>
          <PartMeshes part={part} />
        </group>
        {/* the sensor's field of view opening toward the trace */}
        <mesh position={[0, 0, -0.75]} rotation={[-Math.PI / 2, 0, 0]} material={cone}><cylinderGeometry args={[0.62, 0.06, 1.1, 40, 1, true]} /></mesh>
        <sprite position={[0, 0, -0.14]} scale={[0.55, 0.55, 1]} material={lens} />
      </group>
      <group position={[3.55, 0, 0]}>
        <mesh material={halo}><planeGeometry args={[6.4, 1, 400, 1]} /></mesh>
        <mesh material={core}><planeGeometry args={[6.4, 1, 400, 1]} /></mesh>
      </group>
      {/* scope graticule behind the trace and a floor grid */}
      <gridHelper args={[8, 16, 0x1f6bff, 0x1c2636]} rotation={[Math.PI / 2, 0, 0]} position={[3.6, 0, -0.6]} />
      <gridHelper args={[14, 28, 0x1a2a46, 0x161d28]} position={[2.5, -1.05, 0]} />
    </group>
  );
}

export default function BoomScene() {
  return (
    <Stage label="The instrument boom's sensor head reading out a glowing trace. Moving the cursor changes the frequency and amplitude." camera={[0.4, 0.35, 5.6]} fov={34} bloom={1.0} parallax={0.3}
      fit={(a) => (a < 1.1 ? Math.max(5.6, 1.5 / (Math.tan((17 * Math.PI) / 180) * a)) : 5.6)}>
      <Boom />
    </Stage>
  );
}
