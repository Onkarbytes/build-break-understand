"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { PTR, prefersReduced } from "./Stage";
import { glowTexture, PartMeshes, useProbePart } from "./useProbePart";

/*
 * Research: the instrument boom's sensor sweeps a (simulated) spectrum every few hundredths of a second.
 * Each sweep becomes a ridge; the ridges scroll back into a waterfall, so the landscape is the signal's
 * own history. The cursor tunes the carrier: left/right moves it in frequency, up/down sets its strength.
 */

/** Shared tuning, written by the scene, read by the DOM readout. */
export const TUNE = { f: 3, a: 0.45 };

export const ROWS = 56;
const SAMPLES = 260;
const STEP = 1 / 16; // seconds between sweeps
const TILT = 0.5;

const VERT = /* glsl */ `
  #define ROWS ${ROWS}
  uniform float uF[ROWS]; uniform float uA[ROWS];
  uniform float uBase, uScroll, uW, uDZ, uHS;
  attribute float aX; attribute float aRow; attribute float aSide;
  varying float vD, vY, vH, vPk, vX;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(float x, float id){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash(vec2(i, id)), hash(vec2(i + 1., id)), f); }
  float g(float x, float c, float w){ float d = (x - c) / w; return exp(-d * d); }
  void main(){
    int r = int(aRow);
    float f = uF[r], a = uA[r], id = uBase - aRow, x = aX;
    // carrier with two harmonics, a faint wandering second source, broadband hump and a noise floor
    float c = 0.06 + (f - 1.2) / 6.5 * 0.40;
    float wob = 1.0 + 0.08 * sin(id * 0.9);
    float pk = g(x, c, 0.016) * a * wob;
    float s = pk + g(x, c * 2.0, 0.014) * a * 0.42 + g(x, c * 3.0, 0.012) * a * 0.18;
    s += g(x, 0.78 + 0.09 * sin(id * 0.031), 0.010) * 0.13;
    s += g(x, 0.55, 0.26) * 0.05;
    s += vn(x * 110.0, id) * 0.026 + vn(x * 17.0, id * 0.37) * 0.03;
    // rare single-bin spikes: particle hits on the detector
    float bin = floor(x * 180.0);
    s += step(0.992, hash(vec2(bin, id * 1.7))) * 0.22 * hash(vec2(id, bin));
    s *= smoothstep(0.0, 0.035, x) * smoothstep(1.0, 0.965, x);
    float h = s * uHS;
    vH = h; vY = h * aSide; vPk = pk * uHS; vX = x;
    vD = (aRow + uScroll) / float(ROWS);
    vec3 p = vec3((x - 0.5) * uW, vY, -(aRow + uScroll) * uDZ);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;

const FRAG = /* glsl */ `
  uniform float uT, uPlay;
  varying float vD, vY, vH, vPk, vX;
  void main(){
    float d = max(0.0, vH - vY);
    float px = max(fwidth(vY), 1e-4);
    float line = 1.0 - smoothstep(0.0, px * 1.6, d);
    float glow = exp(-d * 22.0);
    float curtain = exp(-d * 4.0) * 0.06;
    vec3 hot = vec3(1.25, 1.55, 2.4), sig = vec3(0.05, 0.32, 1.6), deep = vec3(0.02, 0.07, 0.42);
    vec3 c = mix(hot, sig, smoothstep(0.0, 0.1, vD));
    c = mix(c, deep, smoothstep(0.22, 0.95, vD));
    c = mix(c, hot * 1.25, smoothstep(0.12, 0.55, vPk) * (1.0 - vD) * 0.85);
    float fade = 1.0 - smoothstep(0.62, 1.0, vD);
    float front = 1.0 + 1.4 * (1.0 - smoothstep(0.0, 0.05, vD));
    float play = exp(-pow((vX - uPlay) * 30.0, 2.0)) * (1.0 - smoothstep(0.0, 0.06, vD)) * 2.5;
    vec3 bg = vec3(0.0056, 0.0065, 0.0075);
    gl_FragColor = vec4(bg + c * (line * (0.9 + play) + glow * 0.22 + curtain) * fade * front, 1.0);
  }`;

function waterfallGeometry() {
  const n = ROWS * SAMPLES * 2;
  const pos = new Float32Array(n * 3), ax = new Float32Array(n), ar = new Float32Array(n), as = new Float32Array(n);
  const idx: number[] = [];
  let v = 0;
  for (let r = 0; r < ROWS; r++) {
    const base = v;
    for (let i = 0; i < SAMPLES; i++) {
      for (let s = 0; s < 2; s++) { ax[v] = i / (SAMPLES - 1); ar[v] = r; as[v] = s; v++; }
      if (i < SAMPLES - 1) {
        const b0 = base + i * 2, t0 = b0 + 1, b1 = b0 + 2, t1 = b0 + 3;
        idx.push(b0, b1, t0, t0, b1, t1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aX", new THREE.BufferAttribute(ax, 1));
  geo.setAttribute("aRow", new THREE.BufferAttribute(ar, 1));
  geo.setAttribute("aSide", new THREE.BufferAttribute(as, 1));
  geo.setIndex(idx);
  return geo;
}

/** A flat sheet of light from the lens down onto the newest sweep, with the read head running along it. */
function fanMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uPlay: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `attribute vec2 aUS; varying vec2 vUS; void main(){ vUS = aUS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uPlay; varying vec2 vUS;
      void main(){
        float s = vUS.y, u = vUS.x / max(s, 1e-4);           // u: across the row, s: lens (0) to row (1)
        float beam = exp(-pow((u - uPlay) * 70.0, 2.0)) * 1.4;
        float sheet = 0.018 * (0.5 + 0.5 * s);
        float a = (sheet + beam) * smoothstep(0.0, 0.08, s);
        gl_FragColor = vec4(vec3(0.35, 0.7, 2.2) * a, 1.0);
      }`,
  });
}

function Boom() {
  const part = useProbePart(["boom"]);
  const head = useRef<THREE.Group>(null);
  const { size } = useThree();
  const portrait = size.width < size.height * 1.1;
  const W = portrait ? 3.7 : 7.2;

  const geo = useMemo(waterfallGeometry, []);
  const hist = useMemo(() => {
    const f = new Array<number>(ROWS), a = new Array<number>(ROWS);
    // start with a drifting history so the landscape has shape before anyone touches it
    for (let r = 0; r < ROWS; r++) { f[r] = 3 + Math.sin(r * 0.13) * 1.6 + Math.sin(r * 0.41) * 0.4; a[r] = 0.42 + Math.sin(r * 0.21 + 1) * 0.16; }
    return { f, a };
  }, []);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      uF: { value: hist.f }, uA: { value: hist.a }, uBase: { value: 1000 }, uScroll: { value: 0 },
      uW: { value: 7.2 }, uDZ: { value: 0.125 }, uHS: { value: 1.75 }, uT: { value: 0 }, uPlay: { value: 0 },
    },
    vertexShader: VERT, fragmentShader: FRAG, toneMapped: false,
  }), [hist]);
  const fan = useMemo(fanMaterial, []);
  const fanGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setAttribute("aUS", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 1]), 2));
    return g;
  }, []);
  const lens = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0.6, 1.0, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); fan.dispose(); fanGeo.dispose(); lens.dispose(); }, [geo, mat, fan, fanGeo, lens]);

  const tune = useRef({ f: 3, a: 0.45, acc: 0, base: 1000, lastX: 0, lastY: 0, idle: 0 });
  const LENS = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, dt) => {
    const red = prefersReduced(), T = tune.current;
    const t = red ? 0 : clock.elapsedTime;
    // the cursor tunes; if nobody has moved it for a while, the carrier drifts on its own
    if (PTR.x !== T.lastX || PTR.y !== T.lastY) { T.idle = 0; T.lastX = PTR.x; T.lastY = PTR.y; } else T.idle += dt;
    const drift = Math.min(1, Math.max(0, (T.idle - 2.5) / 2));
    const wantF = (1.2 + (PTR.x * 0.5 + 0.5) * 6.5) * (1 - drift) + (3.6 + Math.sin(t * 0.23) * 2.2 + Math.sin(t * 0.71) * 0.5) * drift;
    const wantA = (0.12 + (PTR.y * 0.5 + 0.5) * 0.7) * (1 - drift) + (0.45 + Math.sin(t * 0.37) * 0.15) * drift;
    T.f += (wantF - T.f) * Math.min(1, dt * 3);
    T.a += (wantA - T.a) * Math.min(1, dt * 3);
    TUNE.f = T.f; TUNE.a = T.a;

    // push a new sweep into the history at a fixed rate; between pushes the ridges slide back smoothly
    if (!red) {
      T.acc += dt;
      while (T.acc >= STEP) {
        T.acc -= STEP; T.base++;
        hist.f.pop(); hist.f.unshift(T.f); hist.a.pop(); hist.a.unshift(T.a);
      }
    } else { hist.f[0] = T.f; hist.a[0] = T.a; }
    const u = mat.uniforms;
    u.uScroll.value = red ? 0 : T.acc / STEP; u.uBase.value = T.base; u.uT.value = t; u.uW.value = W;
    const play = red ? 0.5 : (t * 0.45) % 1;
    u.uPlay.value = play; fan.uniforms.uPlay.value = play;

    // read head: tilted toward the newest ridge, nodding very slightly with the sweep
    if (head.current) {
      head.current.position.set(-W / 2 - 0.55, 1.05, 0.05);
      head.current.rotation.set(0, -Math.PI / 2, -TILT - (play - 0.5) * 0.08 + PTR.y * 0.03, "ZYX");
      head.current.updateMatrixWorld();
    }
    // fan: lens → left and right ends of the newest ridge's baseline (in the waterfall's frame)
    LENS.set(-W / 2 - 0.55 + Math.cos(TILT) * 0.14, 1.05 - Math.sin(TILT) * 0.14, 0.05);
    const p = fanGeo.attributes.position as THREE.BufferAttribute;
    p.setXYZ(0, LENS.x, LENS.y, LENS.z); p.setXYZ(1, -W / 2, 0, 0); p.setXYZ(2, W / 2, 0, 0); p.needsUpdate = true;
    fanGeo.computeBoundingSphere();
  });

  return (
    <group position={[portrait ? 0.45 : 0.35, -0.75, 1.1]}>
      <mesh geometry={geo} material={mat} frustumCulled={false} />
      <mesh geometry={fanGeo} material={fan} frustumCulled={false} />
      {/* boom along z in the model; turned so the sensor looks along the newest sweep */}
      <group ref={head}>
        <group position={[0, -0.3, 2.95]}><PartMeshes part={part} /></group>
        <sprite position={[0, 0, -0.14]} scale={[0.5, 0.5, 1]} material={lens} />
      </group>
      <gridHelper args={[16, 32, 0x1a2a46, 0x14191f]} position={[0, -0.01, -3]} />
    </group>
  );
}

export default function BoomScene() {
  return (
    <Stage label="A waterfall of a simulated spectrum: each sweep of the instrument boom's sensor becomes a glowing ridge that scrolls back into a landscape of the signal's history. Moving the cursor tunes the carrier." camera={[0.2, 2.4, 6.6]} fov={34} bloom={0.95} parallax={0.35}
      fit={(a) => (a < 1.1 ? Math.max(6.6, 2.6 / (Math.tan((17 * Math.PI) / 180) * a)) : 6.6)}>
      <Boom />
    </Stage>
  );
}
