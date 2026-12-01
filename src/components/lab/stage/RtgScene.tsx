"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { PTR, prefersReduced } from "./Stage";
import { PartMeshes, useProbePart } from "./useProbePart";

/*
 * Prometheus: the RTG power core as stolen fire. The finned cylinder sits in dark metal with its core
 * glowing between the fins. Bring the cursor close and it heats: embers lift off the fins, gather into
 * a flame and cool from blue-white to gold to red as they rise. Click to ignite a flare.
 * An illustration with a toy particle model, not a physical simulation.
 */

/** 0..1, read by the DOM readout. */
export const HEAT = { v: 0 };
/** Bumped by the page on click / tap; the scene fires a flare on each new value. */
export const IGNITE = { n: 0 };
export const PARTICLES = 5000;

const BASE_Y = -0.45;

const NOISE = /* glsl */ `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * n2(p); p = p * 2.02 + 7.1; a *= .5; } return s; }
`;

/** Colour ramp shared by embers and flame: blue-white at the source, then gold, then red as it cools. */
const RAMP = /* glsl */ `
  vec3 ramp(float c){
    vec3 a = vec3(0.30, 0.55, 1.35), b = vec3(1.05, 1.0, 0.95), g = vec3(1.35, 0.68, 0.18), e = vec3(0.65, 0.11, 0.02);
    vec3 col = mix(a, b, smoothstep(0.0, 0.18, c));
    col = mix(col, g, smoothstep(0.18, 0.45, c));
    return mix(col, e, smoothstep(0.45, 0.85, c));
  }
`;

const EVERT = /* glsl */ `
  uniform float uT, uH, uF, uLen, uR, uPx;
  uniform vec3 uC, uA, uU, uV;
  attribute vec4 aS; attribute vec2 aE;
  varying vec3 vCol; varying float vA;
  ${RAMP}
  void main(){
    float u = aS.x, ang = aS.y, sp = aS.z, k = aS.w, rank = aE.x, rnd = aE.y;
    float live = 0.06 + 0.94 * clamp(uH * 1.05 + uF, 0.0, 1.0);
    float l = fract(k + uT * (0.16 + 0.34 * uH + 0.5 * uF) * sp);
    // born on the upper fins, all along the cylinder
    vec3 radial = uU * cos(ang) + uV * sin(ang);
    vec3 p = uC + uA * (u * uLen) + radial * uR;
    // rise and gather toward the middle into a flame; swirl as it goes
    p += vec3(0.0, 1.0, 0.0) * (0.35 + 1.15 * uH + 0.7 * uF) * pow(l, 1.15);
    p -= uA * (u * uLen) * smoothstep(0.0, 1.0, l) * 0.7;
    p += radial * (0.06 + uF * 0.9) * l;
    float s = uT * 1.3 * sp + rnd * 40.0;
    p += vec3(sin(s + l * 7.0), 0.0, cos(s * 0.8 + l * 6.0)) * 0.16 * l * (0.5 + uH);
    vCol = ramp(l * (0.45 + 0.55 * clamp(uH + uF, 0.0, 1.0)));
    vA = (rank < live ? 1.0 : 0.0) * smoothstep(0.0, 0.06, l) * (1.0 - smoothstep(0.55, 1.0, l)) * (0.55 + 0.4 * uH);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_PointSize = uPx * (0.5 + rnd) * (1.15 - 0.7 * l) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const EFRAG = /* glsl */ `
  varying vec3 vCol; varying float vA;
  void main(){
    vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0;
    float a = exp(-d * 4.0) * vA;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vCol * a, 1.0);
  }`;

function flameMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uH: { value: 0 }, uF: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uT, uH, uF; varying vec2 vUv;
      ${NOISE}
      ${RAMP}
      void main(){
        float y = vUv.y, x = vUv.x - 0.5;
        float power = clamp(uH * 1.1 + uF, 0.0, 1.0);
        float n = fbm(vec2(x * 3.0, y * 2.2 - uT * 1.4));
        float m = fbm(vec2(x * 7.0 + 3.0, y * 4.5 - uT * 2.6));
        float wid = mix(0.2, 0.035, pow(y, 0.7)) * (0.7 + 0.6 * n);
        float dx = x + (n - 0.5) * 0.22 * y;
        float body = exp(-dx * dx / (wid * wid));                    // soft sides, no edges
        float reach = 0.25 + 0.75 * power;                          // flame height grows with heat
        body *= 1.0 - smoothstep(reach * 0.55, reach, y + (m - 0.5) * 0.25);
        body *= smoothstep(0.0, 0.06, y);
        float c = clamp(y / max(reach, 0.01), 0.0, 1.0) * (0.45 + 0.55 * power) + (1.0 - m) * 0.12;
        float a = body * 0.42 * pow(power, 1.6) * (0.5 + 0.7 * m);
        gl_FragColor = vec4(ramp(c) * a, 1.0);
      }`,
  });
}

function Rtg() {
  const part = useProbePart(["rtg"]);
  const { gl, size } = useThree();
  const orient = useRef<THREE.Group>(null);
  const flame = useRef<THREE.Mesh>(null);
  const shock = useRef<THREE.Mesh>(null);
  const warm = useRef<THREE.PointLight>(null);
  const cool = useRef<THREE.PointLight>(null);
  const st = useRef({ heat: 0, flare: 0, flareAt: -99, n: IGNITE.n });

  const flameMat = useMemo(flameMaterial, []);
  const shockMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.85, 0.3), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), []);
  const embers = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const s = new Float32Array(PARTICLES * 4), e = new Float32Array(PARTICLES * 2);
    for (let i = 0; i < PARTICLES; i++) {
      s[i * 4] = Math.random() * 2 - 1;
      s[i * 4 + 1] = (0.12 + Math.random() * 0.76) * Math.PI; // upper half of the fins
      s[i * 4 + 2] = 0.6 + Math.random() * 0.8; s[i * 4 + 3] = Math.random();
      e[i * 2] = Math.random(); e[i * 2 + 1] = Math.random();
    }
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PARTICLES * 3), 3));
    geo.setAttribute("aS", new THREE.BufferAttribute(s, 4));
    geo.setAttribute("aE", new THREE.BufferAttribute(e, 2));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uT: { value: 0 }, uH: { value: 0 }, uF: { value: 0 }, uLen: { value: 0.5 }, uR: { value: 0.5 }, uPx: { value: 20 },
        uC: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() },
      },
      vertexShader: EVERT, fragmentShader: EFRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    return { geo, mat };
  }, []);
  useEffect(() => () => { flameMat.dispose(); shockMat.dispose(); embers.geo.dispose(); embers.mat.dispose(); }, [flameMat, shockMat, embers]);

  // dark anodised metal; no blue self-glow on the fins, the light comes from the core and the fire
  useEffect(() => {
    const dark = part.mats.dark as THREE.MeshStandardMaterial;
    dark.color.setHex(0x16191d); dark.metalness = 0.85; dark.roughness = 0.34; dark.envMapIntensity = 0.9;
    part.edgeMat.opacity = 0.12;
  }, [part]);

  const tmp = useMemo(() => ({
    m: new THREE.Matrix3(), c: new THREE.Vector3(), a: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1),
  }), []);
  const col = useMemo(() => ({ cool: new THREE.Color(0.3, 0.6, 1.5), hot: new THREE.Color(1.25, 1.15, 1.0), fire: new THREE.Color(1.5, 0.6, 0.15) }), []);

  useFrame(({ clock, camera }, dt) => {
    const red = prefersReduced(), t = red ? 0 : clock.elapsedTime, S = st.current;
    // heat: how close the cursor is to the core; with no hover (touch), a slow idle breath
    const near = PTR.over ? Math.max(0, 1 - Math.hypot(PTR.sx * 1.2, PTR.sy + 0.1) / 1.1) : 0.2 + 0.12 * Math.sin(t * 0.5);
    S.heat += (near - S.heat) * Math.min(1, dt * (near > S.heat ? 1.4 : 0.6));
    if (IGNITE.n !== S.n) { S.n = IGNITE.n; S.flareAt = clock.elapsedTime; }
    const fa = clock.elapsedTime - S.flareAt;
    S.flare = fa >= 0 && fa < 3 ? Math.exp(-fa * 1.4) * Math.min(1, fa * 10) : 0;
    const h = S.heat; HEAT.v = Math.min(1, h + S.flare * 0.5);

    const o = orient.current; if (!o) return;
    o.position.y = BASE_Y + (red ? 0 : Math.sin(t * 0.7) * 0.025);
    o.updateMatrixWorld();
    // the core's frame in world space: centre, axis, and "up" around the axis for where embers are born
    tmp.c.set(0, 0, 0).applyMatrix4(o.matrixWorld);
    tmp.m.setFromMatrix4(o.matrixWorld);
    const sc = o.scale.x;
    tmp.a.set(0, 0, 1).applyMatrix3(tmp.m).normalize();
    tmp.v.copy(tmp.up).addScaledVector(tmp.a, -tmp.up.dot(tmp.a)).normalize();
    tmp.u.crossVectors(tmp.v, tmp.a).normalize();
    const u = embers.mat.uniforms;
    u.uT.value = t; u.uH.value = h; u.uF.value = S.flare;
    u.uC.value.copy(tmp.c); u.uA.value.copy(tmp.a); u.uU.value.copy(tmp.u); u.uV.value.copy(tmp.v);
    u.uLen.value = 0.36 * sc; u.uR.value = 0.42 * sc; u.uPx.value = 16 * (size.height / 600) * Math.min(2, gl.getPixelRatio());

    // flame sheet above the fins, turned to the camera about the vertical
    if (flame.current) {
      flame.current.position.copy(tmp.c).addScaledVector(tmp.up, 0.25 * sc + 1.0);
      flame.current.rotation.set(0, Math.atan2(camera.position.x - tmp.c.x, camera.position.z - tmp.c.z), 0);
    }
    flameMat.uniforms.uT.value = t; flameMat.uniforms.uH.value = h; flameMat.uniforms.uF.value = S.flare;

    // core rings between the fins: cool blue, white-hot, then fire on a flare; the fins glow faintly when hot
    (part.mats.core as THREE.MeshBasicMaterial).color.copy(col.cool).lerp(col.hot, Math.min(1, h * 1.3)).lerp(col.fire, Math.min(1, S.flare * 1.5));
    const dark = part.mats.dark as THREE.MeshStandardMaterial;
    dark.emissive.setRGB(0.45, 0.12, 0.02); dark.emissiveIntensity = S.flare * 0.08;

    if (warm.current) { warm.current.position.copy(tmp.c).addScaledVector(tmp.up, 1.15); warm.current.intensity = h * 4 + S.flare * 12; }
    if (cool.current) { cool.current.position.copy(tmp.c); cool.current.intensity = 1.2 + (1 - h) * 1.5; }
    if (shock.current) {
      const live = !red && fa >= 0 && fa < 1.1; // no expanding ring under reduced motion
      shock.current.visible = live;
      if (live) {
        shock.current.position.copy(tmp.c);
        shock.current.quaternion.setFromUnitVectors(tmp.z, tmp.a);
        shock.current.scale.setScalar(0.5 * sc + Math.pow(fa / 1.1, 0.6) * 2.2);
        shockMat.opacity = (1 - fa / 1.1) * Math.min(1, fa * 12) * 0.9;
      }
    }
  });

  return (
    <>
      <group ref={orient} position={[0, BASE_Y, 0]} rotation={[0.28, -0.95, 0]} scale={1.35}>
        <group position={[0, 0.3, -2.05]}><PartMeshes part={part} /></group>
      </group>
      <mesh ref={flame} material={flameMat} frustumCulled={false}><planeGeometry args={[2.4, 2.6]} /></mesh>
      <points geometry={embers.geo} material={embers.mat} frustumCulled={false} />
      <mesh ref={shock} material={shockMat} visible={false}><torusGeometry args={[1, 0.012, 6, 128]} /></mesh>
      <pointLight ref={warm} color="#ffb060" distance={4} decay={1.6} intensity={0} />
      <pointLight ref={cool} color="#6fa2ff" distance={2.5} decay={1.6} intensity={1.5} />
    </>
  );
}

export default function RtgScene() {
  return (
    <Stage label="The probe's RTG power core: a dark finned cylinder with a glow between its fins. As the cursor gets close it heats, and embers lift off the fins into a flame. Clicking fires a flare." camera={[0, 0.75, 4.2]} fov={36} bloom={0.85} parallax={0.25}
      fit={(a) => (a < 1.1 ? Math.max(4.2, 1.45 / (Math.tan((18 * Math.PI) / 180) * a)) : 4.2)}>
      <Rtg />
    </Stage>
  );
}
