"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { PTR, prefersReduced } from "./Stage";
import { glowTexture, PartMeshes, useProbePart } from "./useProbePart";

/*
 * Contact: the high-gain antenna on its gimbal, a long way from home. Searching, it follows the cursor and
 * sends out search pings. Pick a channel and it slews to Earth, acquires, then keys "HELLO" in Morse:
 * every dot and dash travels the beam as a packet of light and lands on Earth as a ripple.
 */

export const WORD = "HELLO";
export const MORSE: Record<string, string> = { H: "....", E: ".", L: ".-..", O: "---" };
const UNIT = 0.11; // seconds per Morse unit
const TRAVEL = 1.6; // seconds for a packet to cross the beam

/** Link state for the DOM readout: 0 searching, 1 acquiring, 2 transmitting. letter = index into WORD being keyed. */
export const LINK = { state: 0, letter: -1 };

/** Morse timeline in units: 1 = carrier on. Standard spacing: 1 inside a letter, 3 between letters, 7 between words. */
function morseTimeline() {
  const on: number[] = [], letter: number[] = [];
  [...WORD].forEach((ch, li) => {
    const code = MORSE[ch];
    [...code].forEach((sym, si) => {
      for (let k = 0; k < (sym === "-" ? 3 : 1); k++) { on.push(1); letter.push(li); }
      if (si < code.length - 1) { on.push(0); letter.push(li); }
    });
    const gap = li < WORD.length - 1 ? 3 : 7;
    for (let k = 0; k < gap; k++) { on.push(0); letter.push(li < WORD.length - 1 ? li : -1); }
  });
  return { on, letter };
}

const NOISE3 = /* glsl */ `
  float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * n3(p); p *= 2.03; a *= .5; } return s; }
`;

function earthMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(1, 0.35, 0.55).normalize() }, uPing: { value: 0 } },
    toneMapped: false,
    vertexShader: /* glsl */ `varying vec3 vN, vO, vW;
      void main(){ vO = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform vec3 uSun; uniform float uPing; varying vec3 vN, vO, vW;
      ${NOISE3}
      void main(){
        vec3 n = normalize(vO), N = normalize(vN), V = normalize(cameraPosition - vW);
        float e = fbm(n * 2.4 + 3.1);
        float land = smoothstep(0.53, 0.56, e);
        float ice = smoothstep(0.8, 0.9, abs(n.y) + (e - 0.5) * 0.2);
        float lit = dot(N, uSun), day = smoothstep(-0.08, 0.25, lit);
        vec3 ocean = vec3(0.004, 0.02, 0.07), ground = mix(vec3(0.05, 0.06, 0.035), vec3(0.11, 0.08, 0.05), smoothstep(0.56, 0.7, e));
        vec3 col = mix(ocean, ground, land);
        col = mix(col, vec3(0.6, 0.65, 0.7), ice);
        float cloud = smoothstep(0.55, 0.75, fbm(n * 4.0 + vec3(9.0, 1.0, 4.0)));
        col = mix(col, vec3(0.55), cloud * 0.55);
        vec3 H = normalize(uSun + V);
        float glint = pow(max(dot(N, H), 0.0), 60.0) * (1.0 - land) * (1.0 - cloud) * 0.8;
        col = col * (0.15 + 1.6 * max(lit, 0.0)) * day + glint * day;
        // night side: warm city lights scattered over land
        float city = step(0.86, h3(floor(n * 90.0))) * land * (1.0 - ice) * (1.0 - day) * (0.5 + 0.5 * h3(floor(n * 37.0)));
        col += vec3(1.0, 0.62, 0.3) * city * 0.9;
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col += vec3(0.25, 0.55, 1.6) * rim * (0.25 + 1.2 * max(lit + 0.2, 0.0)) + vec3(0.6, 1.0, 2.4) * rim * uPing * 1.6;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

function atmoMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(1, 0.35, 0.55).normalize() }, uPing: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, toneMapped: false,
    vertexShader: /* glsl */ `varying vec3 vN, vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform vec3 uSun; uniform float uPing; varying vec3 vN, vW;
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        float halo = pow(abs(dot(N, V)), 3.0);              // back faces: bright at the limb, gone at the shell's edge
        float a = halo * (0.35 + 0.8 * max(dot(-N, uSun) + 0.3, 0.0));
        gl_FragColor = vec4(vec3(0.2, 0.5, 1.6) * a * (1.0 + uPing * 2.5), 1.0);
      }`,
  });
}

/** Beam from the feed to Earth; the Morse timeline is sampled with a delay along its length, so packets travel. */
function beamMaterial(seq: THREE.DataTexture, len: number, halo: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: -100 }, uL: { value: 0 }, uSeq: { value: seq }, uLen: { value: len * UNIT }, uTT: { value: TRAVEL } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `varying vec2 vUv; varying float vF;
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal);
        vF = abs(dot(n, normalize(cameraPosition - wp.xyz))); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `uniform float uT, uL, uLen, uTT; uniform sampler2D uSeq; varying vec2 vUv; varying float vF;
      void main(){
        float s = vUv.y;                                   // 0 at the feed, 1 at Earth
        float te = uT - s * uTT;                           // when the light here left the feed
        float on = te < 0.0 ? 0.0 : texture2D(uSeq, vec2(fract(te / uLen), 0.5)).r;
        float body = ${halo ? "pow(vF, 2.5) * 0.35" : "pow(vF, 1.2)"};
        float ends = smoothstep(0.0, 0.02, s) * smoothstep(1.0, 0.97, s);
        float a = uL * ends * body * (0.05 + on * ${halo ? "1.2" : "2.2"});
        gl_FragColor = vec4(mix(vec3(0.25, 0.55, 2.0), vec3(1.3, 1.6, 2.6), on * ${halo ? "0.3" : "0.9"}) * a, 1.0);
      }`,
  });
}

function Starfield() {
  const pts = useMemo(() => {
    const n = 1400, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 30, s = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(a) * s * r; pos[i * 3 + 1] = u * r; pos[i * 3 + 2] = -Math.abs(Math.sin(a) * s * r) - 10;
      const b = 0.35 + Math.random() ** 3 * 1.2, w = Math.random();
      col[i * 3] = b * (0.85 + w * 0.15); col[i * 3 + 1] = b * 0.9; col[i * 3 + 2] = b * (1.0 + (1 - w) * 0.2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return { geo, mat: new THREE.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, toneMapped: false }) };
  }, []);
  useEffect(() => () => { pts.geo.dispose(); pts.mat.dispose(); }, [pts]);
  return <points geometry={pts.geo} material={pts.mat} />;
}

const RINGS = 14;

/** Soft signal ring on a plane: a thin bright band with a faint halo, no hard edges. */
function ringMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uO: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uO; varying vec2 vP;
      void main(){
        float r = length(vP);
        float band = exp(-pow((r - 0.9) / 0.03, 2.0)) + 0.3 * exp(-pow((r - 0.9) / 0.13, 2.0));
        float a = band * uO * (1.0 - smoothstep(0.97, 1.0, r));
        gl_FragColor = vec4(vec3(0.45, 0.8, 2.2) * a, 1.0);
      }`,
  });
}

/** Panel seams for the dish: radial gores and a few concentric rings, on the lathe's u (around) and v (out from the hub). */
function dishPanels() {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#a9adb4";
  for (let i = 0; i < 24; i++) g.fillRect((i / 24) * 512 - 1, 0, 2, 512);
  for (const v of [0.22, 0.45, 0.7]) g.fillRect(0, (1 - v) * 512 - 1, 512, 2);
  // a little panel-to-panel variation so the surface isn't one flat grey
  for (let i = 0; i < 24; i++) for (let j = 0; j < 4; j++) {
    g.fillStyle = `rgba(0,0,0,${(Math.random() * 0.05).toFixed(3)})`;
    const y0 = [0, 0.22, 0.45, 0.7, 1][j], y1 = [0, 0.22, 0.45, 0.7, 1][j + 1];
    g.fillRect((i / 24) * 512 + 1, (1 - y1) * 512 + 1, 512 / 24 - 2, (y1 - y0) * 512 - 2);
  }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return tx;
}
type Ring = { born: number; life: number; from: THREE.Vector3; dir: THREE.Vector3; speed: number; r0: number; r1: number; peak: number };

const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const ROLL = new THREE.Quaternion().setFromAxisAngle(Y, 1.2);

function Link({ locked }: { locked: boolean }) {
  // the whole probe, so it reads as a spacecraft turning its antenna home, not a dish on a pole
  const part = useProbePart(["bus", "antenna", "rtg", "mounts"]);
  const panels = useMemo(dishPanels, []);
  useEffect(() => {
    const w = part.mats.white as THREE.MeshPhysicalMaterial;
    w.map = panels; w.color.setHex(0xd8d9dc); w.envMapIntensity = 0.75; w.roughness = 0.5; w.needsUpdate = true;
  }, [part, panels]);
  useEffect(() => () => panels.dispose(), [panels]);
  const { size } = useThree();
  const portrait = size.width < size.height * 1.1;
  const DISH = useMemo(() => new THREE.Vector3(), []);
  const EARTH = useMemo(() => new THREE.Vector3(), []);
  DISH.set(portrait ? 0.3 : 0.95, portrait ? -1.05 : -0.6, 0.2);
  const SC = portrait ? 0.56 : 0.64;
  EARTH.set(portrait ? -0.9 : -2.0, portrait ? 2.2 : 1.35, portrait ? -3.0 : -2.5);
  const ER = portrait ? 0.5 : 0.58;

  const tl = useMemo(morseTimeline, []);
  const seq = useMemo(() => {
    const d = new Uint8Array(tl.on.length * 4);
    tl.on.forEach((v, i) => { d[i * 4] = v * 255; d[i * 4 + 3] = 255; });
    const tx = new THREE.DataTexture(d, tl.on.length, 1, THREE.RGBAFormat);
    tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.wrapS = THREE.RepeatWrapping; tx.needsUpdate = true;
    return tx;
  }, [tl]);
  const core = useMemo(() => beamMaterial(seq, tl.on.length, false), [seq, tl]);
  const halo = useMemo(() => beamMaterial(seq, tl.on.length, true), [seq, tl]);
  const earth = useMemo(earthMaterial, []);
  const atmo = useMemo(atmoMaterial, []);
  const feedGlow = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0.5, 0.9, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }), []);
  const ringMats = useMemo(() => Array.from({ length: RINGS }, ringMaterial), []);
  const ringGeo = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  useEffect(() => () => { seq.dispose(); core.dispose(); halo.dispose(); earth.dispose(); atmo.dispose(); feedGlow.dispose(); ringMats.forEach((m) => m.dispose()); ringGeo.dispose(); },
    [seq, core, halo, earth, atmo, feedGlow, ringMats, ringGeo]);

  const gimbal = useRef<THREE.Group>(null);
  const feed = useRef<THREE.Object3D>(null);
  const beam = useRef<THREE.Group>(null);
  const globe = useRef<THREE.Mesh>(null);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const st = useRef({ lock: 0, acquiredAt: -1, lastPing: 0, lastUnit: -1, ping: 0, lastArrive: -1 });
  const rings = useMemo<Ring[]>(() => Array.from({ length: RINGS }, () => ({ born: -99, life: 1, from: new THREE.Vector3(), dir: new THREE.Vector3(), speed: 0, r0: 0, r1: 0, peak: 0 })), []);
  const tmp = useMemo(() => ({ dir: new THREE.Vector3(), q: new THREE.Quaternion(), fp: new THREE.Vector3(), axis: new THREE.Vector3(), d: new THREE.Vector3(), at: new THREE.Vector3() }), []);

  const spawn = (now: number, from: THREE.Vector3, dir: THREE.Vector3, speed: number, life: number, r0: number, r1: number, peak: number) => {
    let k = 0; for (let i = 1; i < RINGS; i++) if (rings[i].born < rings[k].born) k = i;
    const r = rings[k]; r.born = now; r.life = life; r.from.copy(from); r.dir.copy(dir); r.speed = speed; r.r0 = r0; r.r1 = r1; r.peak = peak;
  };

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, red = prefersReduced(), S = st.current;
    S.lock += ((locked ? 1 : 0) - S.lock) * Math.min(1, dt * 4);

    // aim: Earth when locked, otherwise the cursor plus a slow search pattern
    const g = gimbal.current; if (!g) return;
    const wob = red ? 0 : 1;
    g.getWorldPosition(tmp.at);
    if (locked) tmp.dir.copy(EARTH).sub(tmp.at).normalize();
    else tmp.dir.set(-1.6 + PTR.x * 1.8 + Math.sin(t * 0.4) * 0.3 * wob, 1.3 + PTR.y * 1.1 + Math.cos(t * 0.33) * 0.25 * wob, 1.2 + PTR.x * 0.4).normalize();
    // point the antenna (+y) at the target, then roll about it so the bus and RTG sit beside the dish, not behind it
    tmp.q.setFromUnitVectors(Y, tmp.dir).multiply(ROLL);
    g.quaternion.slerp(tmp.q, Math.min(1, dt * (locked ? 2.6 : 2.2)));
    tmp.axis.copy(Y).applyQuaternion(g.quaternion);
    feed.current?.getWorldPosition(tmp.fp);

    // acquisition: transmit only once the dish is on target
    const err = locked ? tmp.axis.angleTo(tmp.dir) : 1;
    if (!locked) S.acquiredAt = -1;
    else if (S.acquiredAt < 0 && err < 0.04) { S.acquiredAt = t; S.lastUnit = -1; }
    const tx = S.acquiredAt >= 0 ? t - S.acquiredAt : -1;
    LINK.state = !locked ? 0 : tx < 0 ? 1 : 2;

    // beam: stretch a unit cylinder from the feed to Earth's limb
    if (beam.current) {
      const dist = tmp.d.copy(EARTH).sub(tmp.fp).length() - ER * 0.98;
      tmp.d.normalize();
      beam.current.position.copy(tmp.fp); // the cylinders are offset to run 0..1 along local y
      beam.current.quaternion.setFromUnitVectors(Y, tmp.d);
      beam.current.scale.set(1, dist, 1);
      beam.current.visible = S.lock > 0.01;
    }
    const L = S.lock * (tx >= 0 ? 1 : 0.35);
    for (const m of [core, halo]) { m.uniforms.uT.value = tx >= 0 ? tx : -100; m.uniforms.uL.value = L; }

    const n = tl.on.length;
    if (tx >= 0) {
      const u = Math.floor(tx / UNIT), k = u % n;
      LINK.letter = tl.letter[k];
      // a ring leaves the feed on every key-down, and lands on Earth TRAVEL seconds later
      if (u !== S.lastUnit) {
        const span = tmp.d.copy(EARTH).sub(tmp.fp).length() - ER;
        tmp.d.normalize();
        if (tl.on[k] && !tl.on[(k + n - 1) % n]) spawn(t, tmp.fp, tmp.d, span / TRAVEL, TRAVEL, 0.07, 0.14, 0.9);
        S.lastUnit = u;
      }
      const ua = Math.floor((tx - TRAVEL) / UNIT);
      if (ua >= 0) {
        const ka = ua % n, onA = tl.on[ka];
        if (onA) S.ping = Math.min(1, S.ping + dt * 12);
        if (ua !== S.lastArrive && onA && !tl.on[(ka + n - 1) % n]) {
          tmp.axis.copy(tmp.fp).sub(EARTH).normalize();
          tmp.at.copy(EARTH).addScaledVector(tmp.axis, ER * 0.9);
          spawn(t, tmp.at, tmp.axis, 0.03, 1.0, ER * 1.0, ER * 1.35, 0.3);
          S.lastArrive = ua;
        }
      }
    } else LINK.letter = -1;
    S.ping = Math.max(0, S.ping - dt * 3);
    earth.uniforms.uPing.value = S.ping; atmo.uniforms.uPing.value = S.ping;

    // searching: a wide ping along the dish axis about once a second
    if (!locked && !red && t - S.lastPing > 1.3) { S.lastPing = t; spawn(t, tmp.fp, tmp.axis, 0.8, 1.5, 0.22 * SC * 2, 0.55, 0.26); }

    for (let i = 0; i < RINGS; i++) {
      const r = rings[i], m = ringRefs.current[i]; if (!m) continue;
      const a = (t - r.born) / r.life;
      if (a < 0 || a > 1) { m.visible = false; continue; }
      m.visible = true;
      m.position.copy(r.from).addScaledVector(r.dir, r.speed * (t - r.born));
      m.quaternion.setFromUnitVectors(Z, r.dir);
      const s = r.r0 + (r.r1 - r.r0) * Math.pow(a, 0.7); m.scale.set(s, s, s);
      ringMats[i].uniforms.uO.value = r.peak * Math.sin(Math.PI * Math.min(1, a * 1.2)) * (1 - a * 0.5);
    }
    feedGlow.opacity = 0.35 + S.lock * 0.4 + (tx >= 0 ? tl.on[Math.floor(tx / UNIT) % n] * 0.4 : 0);
    if (globe.current && !red) globe.current.rotation.y += dt * 0.03;
  });

  return (
    <>
      <group position={EARTH.toArray()}>
        <mesh ref={globe} material={earth} rotation={[0.41, 0, 0]}><sphereGeometry args={[ER, 96, 64]} /></mesh>
        <mesh material={atmo} scale={1.12}><sphereGeometry args={[ER, 64, 48]} /></mesh>
      </group>
      <group ref={beam} visible={false}>
        <mesh material={halo} position={[0, 0.5, 0]}><cylinderGeometry args={[0.09, 0.09, 1, 24, 1, true]} /></mesh>
        <mesh material={core} position={[0, 0.5, 0]}><cylinderGeometry args={[0.02, 0.02, 1, 16, 1, true]} /></mesh>
      </group>
      {rings.map((_, i) => <mesh key={i} ref={(m) => { ringRefs.current[i] = m; }} geometry={ringGeo} material={ringMats[i]} visible={false} frustumCulled={false} />)}
      <group position={DISH.toArray()} scale={SC}>
        <group ref={gimbal}>
          <PartMeshes part={part} edges={false} />
          <object3D ref={feed} position={[0, 1.73, 0]} />
          <sprite position={[0, 1.73, 0]} scale={[0.7, 0.7, 1]} material={feedGlow} />
        </group>
      </group>
    </>
  );
}

export default function DishScene({ locked }: { locked: boolean }) {
  return (
    <Stage label="The probe's high-gain antenna far from Earth. It follows the cursor while searching; choosing a channel turns it to Earth, where it sends HELLO in Morse code as pulses of light along the beam." camera={[1.0, 0.3, 6.6]} fov={36} bloom={0.9} parallax={0.25}
      fit={(a) => (a < 1.1 ? Math.max(6.6, 2.3 / (Math.tan((18 * Math.PI) / 180) * a)) : 6.6)}>
      <Starfield />
      <Link locked={locked} />
    </Stage>
  );
}
