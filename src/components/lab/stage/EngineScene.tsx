"use client";

import { MeshReflectorMaterial } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { prefersReduced } from "./Stage";
import { glowTexture, PartMeshes, useProbePart } from "./useProbePart";

/*
 * Projects: a static fire. The probe's engine is bolted into a steel thrust frame in a dark test cell.
 * Hold to fire: the exhaust is a jet of particles with shock diamonds near the exit, the bell heats from
 * the throat outward, the wet floor picks up the glow, and smoke hangs in the cell after shutdown.
 */

const EXHAUST = 16000;
const SMOKE = 420;

const JVERT = /* glsl */ `
  uniform float uT, uTh, uPx, uRe;
  uniform vec3 uE, uX, uY, uZ;
  attribute vec4 aS; attribute float aR;
  varying vec3 vCol; varying float vA;
  float hh(float n){ return fract(sin(n) * 43758.5453); }
  void main(){
    float r0 = aS.x, ang = aS.y, k = aS.z, sp = aS.w;
    float th = uTh;
    float L = 0.6 + 4.6 * th;                                  // jet length grows with throttle
    float life = fract(k + uT * (1.1 + 0.9 * th) * sp);
    float x = pow(life, 0.85) * L;
    // the jet stays collimated near the exit, then spreads and breaks up
    float spread = uRe * (sqrt(r0) * (0.95 - 0.25 * smoothstep(0.0, 0.8, x)) + x * 0.11 * (0.4 + r0));
    float turb = life * life * 0.35 * (0.5 + r0);
    float s = uT * 6.0 * sp + aR * 50.0;
    vec3 off = uY * (cos(ang) * spread + sin(s) * turb) + uZ * (sin(ang) * spread + cos(s * 1.3) * turb);
    vec3 p = uE + uX * x + off;
    // shock diamonds: bright knots along the core near the exit
    float diamonds = pow(max(0.0, cos(x * 9.0)), 12.0) * exp(-x * 0.9) * (1.0 - r0);
    vec3 hot = vec3(1.25, 1.45, 2.1), mid = vec3(0.22, 0.48, 1.7), far = vec3(0.32, 0.14, 0.62);
    vec3 col = mix(hot, mid, smoothstep(0.0, 0.3, life + r0 * 0.25));
    col = mix(col, far, smoothstep(0.35, 0.95, life));
    vCol = col * (1.0 + diamonds * 2.5);
    vA = step(0.004, th) * smoothstep(0.0, 0.03, life) * (1.0 - smoothstep(0.5, 1.0, life)) * (0.07 + 0.1 * th) * (1.25 - r0 * 0.6);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_PointSize = uPx * (0.9 + aR * 1.1) * (0.6 + life * 3.2) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const SVERT = /* glsl */ `
  uniform float uT, uLit, uAmt, uPx;
  uniform vec3 uE, uX;
  attribute vec4 aS; attribute float aR;
  varying vec3 vCol; varying float vA;
  void main(){
    float k = aS.x, d = aS.y, ang = aS.z, sp = aS.w;
    float life = fract(k + uT * 0.035 * sp);
    // smoke gathers downstream of the jet, billows up and out and thins away
    vec3 p = uE + uX * (1.8 + d * 3.2 + life * 0.6);
    p += vec3(0.0, 1.0, 0.0) * (life * 1.3 + sin(uT * 0.3 + aR * 9.0) * 0.08);
    p += vec3(cos(ang), 0.0, sin(ang)) * (0.25 + life * 0.9) * (0.5 + aR);
    vCol = mix(vec3(0.05, 0.055, 0.065), vec3(0.18, 0.28, 0.62), uLit);
    vA = uAmt * sin(3.14159 * life) * 0.07;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_PointSize = uPx * (14.0 + aR * 16.0) * (0.6 + life) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const PFRAG = /* glsl */ `
  varying vec3 vCol; varying float vA;
  void main(){
    vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0;
    float a = exp(-d * 3.5) * vA;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vCol * a, ADDITIVE ? 1.0 : a);
  }`;

function points(n: number, vert: string, additive: boolean, seed: (i: number, s: Float32Array, r: Float32Array) => void) {
  const geo = new THREE.BufferGeometry();
  const s = new Float32Array(n * 4), r = new Float32Array(n);
  for (let i = 0; i < n; i++) seed(i, s, r);
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute("aS", new THREE.BufferAttribute(s, 4));
  geo.setAttribute("aR", new THREE.BufferAttribute(r, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uTh: { value: 0 }, uPx: { value: 20 }, uRe: { value: 0.45 }, uLit: { value: 0 }, uAmt: { value: 0 },
      uE: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3() }, uY: { value: new THREE.Vector3() }, uZ: { value: new THREE.Vector3() },
    },
    vertexShader: vert,
    fragmentShader: PFRAG.replace("ADDITIVE ? 1.0 : a", additive ? "1.0" : "a").replace("vCol * a,", additive ? "vCol * a," : "vCol,"),
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false,
  });
  return { geo, mat };
}

/** Continuous hot core just past the exit, so the jet reads as gas and not only as particles. */
function coreMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uTh: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `varying vec2 vUv; varying float vF;
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal);
        vF = abs(dot(n, normalize(cameraPosition - wp.xyz))); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `uniform float uT, uTh; varying vec2 vUv; varying float vF;
      void main(){
        float s = 1.0 - vUv.y;                                   // 0 at the exit
        float fall = pow(1.0 - s, 1.8) * smoothstep(0.0, 0.03, s);
        float flick = 0.85 + 0.15 * sin(uT * 60.0 + s * 30.0);
        float a = uTh * fall * pow(vF, 1.4) * 0.55 * flick;
        gl_FragColor = vec4(mix(vec3(1.2, 1.4, 2.2), vec3(0.25, 0.5, 1.8), s) * a, 1.0);
      }`,
  });
}

/** Emissive ramp along the bell (v = 0 at the throat): the throat glows first, the rim last. */
function heatRamp() {
  const c = document.createElement("canvas"); c.width = 4; c.height = 256;
  const g = c.getContext("2d")!, grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.14, "#9a9a9a"); grad.addColorStop(0.38, "#202020"); grad.addColorStop(0.7, "#000000");
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  return new THREE.CanvasTexture(c);
}

function ThrustFrame({ steel, bolt }: { steel: THREE.Material; bolt: THREE.Material }) {
  // square steel tube members
  const beam = (len: number, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], key?: string) => (
    <mesh key={key} material={steel} position={pos} rotation={rot}><boxGeometry args={[0.09, len, 0.09]} /></mesh>
  );
  return (
    <group position={[-2.02, 0, 0]}>
      {/* two uprights, a cross-head, a thrust plate, diagonal braces to the floor */}
      {beam(2.1, [0, 0.17, -0.62], [0, 0, 0], "a")}
      {beam(2.1, [0, 0.17, 0.62], [0, 0, 0], "b")}
      {beam(1.44, [0, 1.17, 0], [Math.PI / 2, 0, 0], "c")}
      {beam(1.44, [0, -0.62, 0], [Math.PI / 2, 0, 0], "d")}
      {beam(1.3, [-0.45, -0.3, -0.62], [0, 0, -0.75], "e")}
      {beam(1.3, [-0.45, -0.3, 0.62], [0, 0, -0.75], "f")}
      <mesh material={steel} position={[0.08, 0, 0]}><boxGeometry args={[0.06, 1.05, 1.05]} /></mesh>
      {[-0.4, 0.4].flatMap((y) => [-0.4, 0.4].map((z) => (
        <mesh key={`${y}${z}`} material={bolt} position={[0.12, y, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.03, 0.03, 0.03, 10]} /></mesh>
      )))}
      {/* feed lines from the frame to the chamber */}
      <mesh material={bolt} position={[0.32, 0.22, 0.12]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.022, 0.022, 0.45, 10]} /></mesh>
      <mesh material={bolt} position={[0.32, -0.2, -0.1]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.018, 0.018, 0.45, 10]} /></mesh>
    </group>
  );
}

function Engine({ throttle }: { throttle: { current: number } }) {
  const part = useProbePart(["propulsion"]);
  const { gl, size } = useThree();
  const portrait = size.width < size.height * 1.1;
  const rig = useRef<THREE.Group>(null);
  const exit = useRef<THREE.Object3D>(null);
  const plumeLight = useRef<THREE.PointLight>(null);
  const flash = useRef<THREE.Sprite>(null);
  const knots = useRef<(THREE.Sprite | null)[]>([]);
  const st = useRef({ heat: 0, smoke: 0, lit: 0 });

  const ramp = useMemo(heatRamp, []);
  const coreMat = useMemo(coreMaterial, []);
  const coreRef = useRef<THREE.Mesh>(null);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x1b1e22, metalness: 0.75, roughness: 0.48 }), []);
  const bolt = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x5d636b, metalness: 1, roughness: 0.3 }), []);
  const glowMat = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0.9, 1.15, 2.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }), []);
  const knotMat = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(1.1, 1.3, 2.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 }), []);
  const jet = useMemo(() => points(EXHAUST, JVERT, true, (i, s, r) => {
    s[i * 4] = Math.random(); s[i * 4 + 1] = Math.random() * Math.PI * 2; s[i * 4 + 2] = Math.random(); s[i * 4 + 3] = 0.75 + Math.random() * 0.5; r[i] = Math.random();
  }), []);
  const smoke = useMemo(() => points(SMOKE, SVERT, false, (i, s, r) => {
    s[i * 4] = Math.random(); s[i * 4 + 1] = Math.random(); s[i * 4 + 2] = Math.random() * Math.PI * 2; s[i * 4 + 3] = 0.6 + Math.random() * 0.8; r[i] = Math.random();
  }), []);
  useEffect(() => () => {
    ramp.dispose(); coreMat.dispose(); steel.dispose(); bolt.dispose(); glowMat.dispose(); knotMat.dispose();
    jet.geo.dispose(); jet.mat.dispose(); smoke.geo.dispose(); smoke.mat.dispose();
  }, [ramp, coreMat, steel, bolt, glowMat, knotMat, jet, smoke]);

  // the bell: heat-tinted metal that glows from the throat outward as it heats
  useEffect(() => {
    const bell = part.mats.bell as THREE.MeshStandardMaterial;
    bell.emissiveMap = ramp; bell.emissive.setRGB(1, 0.36, 0.08); bell.emissiveIntensity = 0; bell.needsUpdate = true;
    const dark = part.mats.dark as THREE.MeshStandardMaterial;
    dark.color.setHex(0x1b1e22);
  }, [part, ramp]);

  const tmp = useMemo(() => ({ e: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), q: new THREE.Quaternion() }), []);

  useFrame(({ clock }, dt) => {
    // reduced motion: the jet still lights with the throttle but holds still, with no flicker and no shake
    const th = throttle.current, red = prefersReduced(), t = red ? 0 : clock.elapsedTime, S = st.current;
    // the bell heats slowly and cools slower; smoke builds while firing and hangs after
    S.heat += ((th > 0.05 ? th : 0) - S.heat) * Math.min(1, dt * (th > S.heat ? 0.5 : 0.18));
    S.smoke += ((th > 0.1 ? 1 : 0) - S.smoke) * Math.min(1, dt * (th > 0.1 ? 0.35 : 0.08));
    S.lit += (th - S.lit) * Math.min(1, dt * 6);

    const bell = part.mats.bell as THREE.MeshStandardMaterial;
    bell.emissive.setRGB(1, 0.22 + S.heat * 0.3, 0.04 + S.heat * 0.12);
    bell.emissiveIntensity = S.heat * S.heat * 1.4;

    if (rig.current) {
      const k = red ? 0 : th * th * 0.01;
      rig.current.position.set((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, 0);
    }
    const ex = exit.current; if (!ex) return;
    ex.updateWorldMatrix(true, false);
    ex.getWorldPosition(tmp.e); ex.getWorldQuaternion(tmp.q);
    tmp.x.set(0, -1, 0).applyQuaternion(tmp.q); tmp.y.set(1, 0, 0).applyQuaternion(tmp.q); tmp.z.set(0, 0, 1).applyQuaternion(tmp.q);
    const px = 15 * (size.height / 600) * Math.min(2, gl.getPixelRatio());
    for (const m of [jet.mat, smoke.mat]) {
      const u = m.uniforms;
      u.uT.value = t; u.uTh.value = th; u.uPx.value = px; u.uRe.value = 0.45;
      u.uE.value.copy(tmp.e); u.uX.value.copy(tmp.x); u.uY.value.copy(tmp.y); u.uZ.value.copy(tmp.z);
    }
    smoke.mat.uniforms.uLit.value = S.lit; smoke.mat.uniforms.uAmt.value = S.smoke;

    coreMat.uniforms.uT.value = t; coreMat.uniforms.uTh.value = th;
    if (coreRef.current) coreRef.current.scale.set(0.8 + th * 0.2, 0.3 + th * 0.7, 0.8 + th * 0.2);
    const flick = red ? 1 : 0.85 + Math.random() * 0.3;
    if (plumeLight.current) { plumeLight.current.position.copy(tmp.e).addScaledVector(tmp.x, 0.9); plumeLight.current.intensity = th * 26 * flick; }
        if (flash.current) { const s = 0.12 + th * 0.5; flash.current.position.copy(tmp.e).addScaledVector(tmp.x, 0.05); flash.current.scale.set(s, s, 1); glowMat.opacity = Math.min(0.75, th * 0.9); }
    // shock diamonds: four knots spaced along the core, fading downstream
    knotMat.opacity = Math.max(0, th - 0.25) * 0.9;
    knots.current.forEach((k, i) => {
      if (!k) return;
      const d = (0.32 + i * 0.36) * (0.55 + 0.45 * th);
      k.position.copy(tmp.e).addScaledVector(tmp.x, d);
      const s = (0.28 - i * 0.045) * (0.85 + (red ? 0 : Math.sin(t * 40 + i * 2) * 0.12));
      k.scale.set(s * 1.35, s, 1); k.visible = th > 0.25;
    });
  });

  return (
    <group position={[portrait ? 0.75 : 0.15, 0, 0]}>
      <group ref={rig}>
        <ThrustFrame steel={steel} bolt={bolt} />
        {/* engine on its side, nozzle pointing right; local -y is downstream */}
        <group rotation={[0, -0.12, Math.PI / 2]} position={[-1.5, 0, 0]}>
          <group position={[0, 1.0, 0]}>
            <PartMeshes part={part} edges={false} />
            <mesh position={[0, -0.53, 0]} material={steel}><boxGeometry args={[1.0, 0.08, 1.0]} /></mesh>
            <mesh position={[0, -0.6, 0]} rotation={[Math.PI / 2, 0, 0]} material={bolt}><torusGeometry args={[0.55, 0.03, 8, 48]} /></mesh>
            <object3D ref={exit} position={[0, -1.47, 0]} />
            <group ref={coreRef} position={[0, -1.47, 0]}>
              <mesh position={[0, -1.1, 0]} material={coreMat} renderOrder={2}><cylinderGeometry args={[0.36, 0.2, 2.2, 32, 1, true]} /></mesh>
            </group>
          </group>
        </group>
      </group>
      <points geometry={smoke.geo} material={smoke.mat} frustumCulled={false} renderOrder={1} />
      <points geometry={jet.geo} material={jet.mat} frustumCulled={false} renderOrder={2} />
      <sprite ref={flash} material={glowMat} renderOrder={3} />
      {[0, 1, 2, 3].map((i) => <sprite key={i} ref={(s) => { knots.current[i] = s; }} material={knotMat} renderOrder={3} visible={false} />)}
      <pointLight ref={plumeLight} color="#8fb4ff" distance={7} decay={1.5} intensity={0} />
      {/* wet concrete floor of the test cell */}
      <mesh position={[0, -0.88, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[30, 14]} />
        <MeshReflectorMaterial blur={[260, 80]} resolution={512} mixBlur={1} mixStrength={2.2} roughness={0.9} depthScale={0.8} minDepthThreshold={0.3} maxDepthThreshold={1.3} color="#0c0e11" metalness={0.4} mirror={0.55} />
      </mesh>
      {/* back wall, barely there, so the cell has depth */}
      <mesh position={[0, 2, -3.2]}><planeGeometry args={[30, 8]} /><meshStandardMaterial color="#0f1114" roughness={0.95} /></mesh>
    </group>
  );
}

export default function EngineScene({ throttle }: { throttle: { current: number } }) {
  return (
    <Stage label="A static fire in a dark test cell: the probe's engine is bolted into a steel thrust frame. Holding the fire button lights a blue exhaust jet with shock diamonds; the nozzle heats and smoke hangs after shutdown." camera={[0.3, 0.55, 5.4]} fov={34} bloom={0.85} parallax={0.25}
      fit={(a) => (a < 1.1 ? Math.max(5.4, 1.95 / (Math.tan((17 * Math.PI) / 180) * a)) : 5.4)}>
      <Engine throttle={throttle} />
    </Stage>
  );
}
