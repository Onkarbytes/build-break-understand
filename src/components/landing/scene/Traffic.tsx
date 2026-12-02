"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { BRAND } from "@/lib/brand";
import { INTRO_R0, introPose, SUN_INTRO } from "@/lib/intro";
import { PLANET_RADIUS } from "@/lib/planet";
import { clamp01, smooth, TAU } from "@/lib/random";
import { angularSpeed, BASES, CRAFT, craftAngle, craftLocal } from "@/lib/traffic";
import { S } from "../state";
import { cloudShade } from "./cloudShade";

const Y = new THREE.Vector3(0, 1, 0);
const TRAIL = 48;

/** Clicks only count in the establishing view, and only if the pointer barely moved (a drag spins the planet). */
const usable = (e: ThreeEvent<MouseEvent>) => S.phase === 0 && S.prog < 0.03 && !S.introOn && e.delta < 6;

function Satellite() {
  return (
    <group>
      <mesh><boxGeometry args={[0.9, 0.9, 1.3]} /><meshStandardMaterial color={BRAND.bone} flatShading roughness={0.5} metalness={0.3} /></mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.7, 0, 0]}><boxGeometry args={[2.3, 0.05, 0.9]} /><meshStandardMaterial color={0x1a2c5c} roughness={0.35} metalness={0.6} emissive={0x0b1a40} /></mesh>
      ))}
      <mesh position={[0, 0.75, 0]}><cylinderGeometry args={[0.02, 0.02, 0.6, 4]} /><meshBasicMaterial color={BRAND.bone} /></mesh>
      <mesh position={[0, 1.08, 0]}><sphereGeometry args={[0.12, 8, 6]} /><meshBasicMaterial color={BRAND.signal} /></mesh>
    </group>
  );
}

function Station() {
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.55, 0.55, 3.2, 10]} /><meshStandardMaterial color={BRAND.bone} flatShading roughness={0.55} metalness={0.25} /></mesh>
      <mesh><boxGeometry args={[6.4, 0.18, 0.18]} /><meshStandardMaterial color={BRAND.graphite} roughness={0.6} /></mesh>
      {[-2.6, -1.6, 1.6, 2.6].map((x) => (
        <mesh key={x} position={[x, 0, 0]}><boxGeometry args={[0.7, 0.04, 2.6]} /><meshStandardMaterial color={0x1a2c5c} roughness={0.35} metalness={0.6} emissive={0x0b1a40} /></mesh>
      ))}
      <mesh position={[0, 0, 1.75]}><sphereGeometry args={[0.5, 10, 8]} /><meshStandardMaterial color={BRAND.bone} flatShading /></mesh>
      <mesh position={[0, 0.7, 0]}><sphereGeometry args={[0.1, 6, 6]} /><meshBasicMaterial color={0xffb070} /></mesh>
    </group>
  );
}

function Debris() {
  return (
    <mesh scale={[1.1, 0.6, 0.8]}><tetrahedronGeometry args={[0.9, 0]} /><meshStandardMaterial color={0x8a8f93} flatShading roughness={0.8} metalness={0.4} /></mesh>
  );
}

function Plane({ blink }: { blink: React.Ref<THREE.Group> }) {
  return (
    <group scale={0.5}>
      <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.18, 0.12, 2, 6]} /><meshStandardMaterial color={0xf4f2ec} flatShading roughness={0.5} /></mesh>
      <mesh position={[0, 0, 0.1]}><boxGeometry args={[2.4, 0.05, 0.45]} /><meshStandardMaterial color={0xf4f2ec} flatShading /></mesh>
      <mesh position={[0, 0.25, -0.85]}><boxGeometry args={[0.05, 0.5, 0.35]} /><meshStandardMaterial color={0xf4f2ec} flatShading /></mesh>
      <mesh position={[0, 0, -0.85]}><boxGeometry args={[0.9, 0.04, 0.25]} /><meshStandardMaterial color={0xf4f2ec} flatShading /></mesh>
      <group ref={blink}>
        <mesh position={[-1.2, 0, 0.1]}><sphereGeometry args={[0.09, 6, 4]} /><meshBasicMaterial color={0xff4040} /></mesh>
        <mesh position={[1.2, 0, 0.1]}><sphereGeometry args={[0.09, 6, 4]} /><meshBasicMaterial color={0x40ff80} /></mesh>
      </group>
    </group>
  );
}

/** A lost astronaut, far out and tumbling slowly. An easter egg: clicking it says so. */
function Astronaut() {
  const g = useRef<THREE.Group>(null);
  const home = useMemo(() => new THREE.Vector3(30, 61, 4), []);
  useFrame(() => {
    if (!g.current) return;
    const t = S.simT;
    g.current.position.copy(S.planetPos).add(home).add(new THREE.Vector3(Math.sin(t * 0.11) * 3, Math.sin(t * 0.07) * 2, 0));
    g.current.rotation.set(t * 0.21, t * 0.13, t * 0.17);
  });
  return (
    <group ref={g}
      onClick={(e) => { if (!usable(e)) return; e.stopPropagation(); S.egg("astronaut"); }}
      onPointerOver={() => { S.hoverCraft = 99; }} onPointerOut={() => { S.hoverCraft = -1; }}>
      <mesh><capsuleGeometry args={[0.32, 0.5, 4, 8]} /><meshStandardMaterial color={0xf4f2ec} flatShading roughness={0.6} /></mesh>
      <mesh position={[0, 0.62, 0]}><sphereGeometry args={[0.3, 10, 8]} /><meshStandardMaterial color={0xf4f2ec} flatShading /></mesh>
      <mesh position={[0, 0.62, 0.17]}><sphereGeometry args={[0.2, 10, 8]} /><meshStandardMaterial color={0x1f3a7a} roughness={0.1} metalness={0.8} /></mesh>
      <mesh position={[0, 0.15, -0.38]}><boxGeometry args={[0.5, 0.6, 0.25]} /><meshStandardMaterial color={0xd8d5cc} flatShading /></mesh>
      <mesh><sphereGeometry args={[3.2, 8, 6]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
    </group>
  );
}

/** A small flock that crosses the opening shot, close to the camera, and is gone once it pulls back. */
function Birds() {
  const n = 9;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    // a V: two thin wings meeting at the body, tips raised (scaling y flaps them)
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.12, -0.7, 0.3, -0.1, 0, 0, -0.08, 0, 0, 0.12, 0, 0, -0.08, 0.7, 0.3, -0.1], 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), side: new THREE.Vector3(), basis: new THREE.Matrix4() }), []);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    m.visible = S.introOn && S.intro < 0.3;
    if (!m.visible) return;
    const pose = introPose(S.portrait), u = S.intro, t = S.simT;
    tmp.side.crossVectors(pose.t, pose.n0).normalize();
    tmp.basis.makeBasis(tmp.side, pose.n0, pose.t);
    tmp.q.setFromRotationMatrix(tmp.basis);
    for (let i = 0; i < n; i++) {
      const row = Math.ceil(i / 2), sgn = i === 0 ? 0 : i % 2 ? 1 : -1;
      tmp.p.copy(S.planetPos).addScaledVector(pose.n0, INTRO_R0 + 1.4 + Math.sin(t * 0.7 + i) * 0.08)
        .addScaledVector(pose.t, 13 + u * 30 - row * 0.9).addScaledVector(tmp.side, sgn * row * 0.8 - 2);
      const flap = Math.sin(t * 9 + i * 1.3);
      tmp.s.set(0.4, (flap * 0.9 + 0.1) * 0.7, 0.4);
      m.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s));
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[geo, undefined, n]} frustumCulled={false}>
      <meshBasicMaterial color={0x16181b} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/** Extra cloud puffs on the opening shot's path, so the camera climbs through a layer instead of past an empty sky. */
function AscentClouds() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const local = useMemo(() => {
    const out: { p: THREE.Vector3; s: THREE.Vector3; portrait: boolean }[] = [];
    for (const portrait of [false, true]) {
      const pose = introPose(portrait), side = new THREE.Vector3().crossVectors(pose.t, pose.n0).normalize();
      const at = pose.n0.clone().addScaledVector(pose.t, 0.12).normalize().lerp(pose.nF, 0.055).normalize();
      // the deck sits over the climb point and behind it, not ahead: the ground pass looks out toward an open
      // sunrise, and the camera rises through the deck (puffs near the lens fade out, see nearFade)
      for (let i = 0; out.filter((o) => o.portrait === portrait).length < 30 && i < 600; i++) {
        const along = -10 + Math.random() * 15, lat = (Math.random() - 0.5) * 22;
        if (Math.abs(lat) < 1.6 && Math.abs(along) < 1.6) continue; // a small hole right on the camera's path
        const shell = PLANET_RADIUS * (1.185 + Math.random() * 0.035);
        const p = at.clone().multiplyScalar(shell).addScaledVector(pose.t, along).addScaledVector(side, lat);
        // keep a clear window to the sun from every point of the ground pass (on a tall phone lens a puff
        // sat right across it)
        const blocksSun = [0, 0.5, 1].some((k) => {
          const cam = pose.n0.clone().addScaledVector(pose.t, 0.12 * k).normalize().multiplyScalar(INTRO_R0);
          return p.clone().sub(cam).normalize().angleTo(SUN_INTRO) < 0.42;
        });
        if (blocksSun) continue;
        const cs = 1 + Math.random() * 1.3;
        out.push({ p, s: new THREE.Vector3(cs * 1.4, cs * 0.6, cs), portrait });
      }
    }
    return out;
  }, []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3() }), []);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    // only for the climb: they shrink away as the shot pulls back and are gone once it ends. Left in place, this
    // deck (above the planet's own, and not turning with it) ended up as a white wall on the lower-right limb of
    // the establishing view. Kept drawn under the preloader so the shader compiles before the shot.
    const life = S.introOn ? 1 - smooth(clamp01((S.intro - 0.62) / 0.3)) : 0;
    m.visible = life > 0.001 || !S.booted;
    if (!m.visible) return;
    const sc = S.booted ? life : 1;
    let k = 0;
    for (const o of local) {
      if (o.portrait !== S.portrait) continue;
      tmp.q.setFromUnitVectors(Y, tmp.p.copy(o.p).normalize());
      m.setMatrixAt(k++, tmp.m.compose(tmp.p.copy(o.p).add(S.planetPos), tmp.q, tmp.s.copy(o.s).multiplyScalar(sc)));
    }
    m.count = k;
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, local.length]} frustumCulled={false}>
      {/* same puffs as the planet's cloud layer (see cloudShade) */}
      <icosahedronGeometry args={[1, 2]} />
      <meshStandardMaterial color={0xffffff} flatShading roughness={1} transparent opacity={0.94} onBeforeCompile={cloudShade} />
    </instancedMesh>
  );
}

/** Satellites, a station, a debris fragment and flights around the planet. Each one opens a readout card. */
export default function Traffic() {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const blinks = useRef<(THREE.Group | null)[]>([]);
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Vector3(), r: new THREE.Vector3(), proj: new THREE.Vector3(), m: new THREE.Matrix4() }), []);

  const rings = useMemo(() => CRAFT.map((c, i) => {
    if (c.model === "plane") return null;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 160; k++) pts.push(craftLocal(i, (k / 160) * TAU));
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: BRAND.bone, transparent: true, opacity: 0.08, depthWrite: false }));
    l.frustumCulled = false;
    return l;
  }), []);

  const trails = useMemo(() => CRAFT.map((c) => {
    if (c.model !== "plane") return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
    const col = new Float32Array(TRAIL * 3);
    for (let k = 0; k < TRAIL; k++) { const a = Math.pow(1 - k / (TRAIL - 1), 1.6) * 0.55; col.set([a, a, a], k * 3); }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    l.frustumCulled = false;
    return l;
  }), []);

  useFrame(({ camera, size }) => {
    const t = S.simT, z = S.zoom;
    CRAFT.forEach((c, i) => {
      const g = groups.current[i];
      if (!g) return;
      const th = craftAngle(i, t);
      craftLocal(i, th, tmp.p);
      // tangent (direction of travel) and radial up
      const { a, b } = BASES[i];
      tmp.q.copy(a).multiplyScalar(-Math.sin(th)).addScaledVector(b, Math.cos(th));
      tmp.r.copy(tmp.p).normalize();
      g.position.copy(tmp.p).add(S.planetPos);
      g.up.copy(tmp.r);
      g.lookAt(tmp.proj.copy(g.position).add(tmp.q));
      if (c.model === "station") g.rotateZ(t * 0.05);
      if (c.model === "debris") g.rotation.set(t * 0.9, t * 0.6, t * 0.4);
      const bl = blinks.current[i];
      if (bl) bl.visible = Math.sin(t * 5 + i) > 0.6;
      const ring = rings[i];
      if (ring) {
        ring.position.copy(S.planetPos);
        const hot = S.sel === i || S.hoverCraft === i;
        const m = ring.material as THREE.LineBasicMaterial;
        m.color.setHex(hot ? BRAND.signal : BRAND.bone);
        m.opacity = (hot ? 0.6 : 0.07) * (1 - z);
      }
      const tr = trails[i];
      if (tr) {
        const pos = tr.geometry.attributes.position as THREE.BufferAttribute, w = angularSpeed(c) >= 0 ? 1 : -1;
        for (let k = 0; k < TRAIL; k++) {
          craftLocal(i, th - w * (k / TRAIL) * 0.42, tmp.proj).multiplyScalar(0.9995).add(S.planetPos);
          pos.setXYZ(k, tmp.proj.x, tmp.proj.y, tmp.proj.z);
        }
        pos.needsUpdate = true;
      }
    });

    // readout card: pinned beside the inspected craft, with a leader line to it
    const card = S.dom.craft, line = S.dom.craftLine as unknown as SVGLineElement | null, dot = S.dom.craftDot as unknown as SVGCircleElement | null;
    if (card && S.sel >= 0 && groups.current[S.sel]) {
      tmp.proj.copy(groups.current[S.sel]!.position).project(camera);
      const x = (tmp.proj.x * 0.5 + 0.5) * size.width, y = (-tmp.proj.y * 0.5 + 0.5) * size.height;
      const narrow = size.width < 700;
      const cx = narrow ? 16 : Math.min(size.width - card.offsetWidth - 24, x + 90), cy = narrow ? size.height - card.offsetHeight - 90 : Math.max(80, Math.min(size.height - card.offsetHeight - 80, y - card.offsetHeight - 40));
      card.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      card.style.opacity = String(S.focus);
      if (line && dot) {
        const ax = cx, ay = narrow ? cy : cy + card.offsetHeight;
        line.setAttribute("x1", x.toFixed(1)); line.setAttribute("y1", y.toFixed(1));
        line.setAttribute("x2", ax.toFixed(1)); line.setAttribute("y2", ay.toFixed(1));
        dot.setAttribute("cx", x.toFixed(1)); dot.setAttribute("cy", y.toFixed(1));
      }
    }
  });

  return (
    <>
      {rings.map((r, i) => r && <primitive key={`r${i}`} object={r} />)}
      {trails.map((r, i) => r && <primitive key={`t${i}`} object={r} />)}
      {CRAFT.map((c, i) => (
        <group
          key={c.name}
          ref={(el) => { groups.current[i] = el; }}
          onClick={(e) => { if (!usable(e)) return; e.stopPropagation(); S.select(S.sel === i ? -1 : i); }}
          onPointerOver={(e) => { e.stopPropagation(); S.hoverCraft = i; }}
          onPointerOut={() => { if (S.hoverCraft === i) S.hoverCraft = -1; }}
        >
          {c.model === "sat" && <Satellite />}
          {c.model === "station" && <Station />}
          {c.model === "debris" && <Debris />}
          {c.model === "plane" && <Plane blink={(el) => { blinks.current[i] = el; }} />}
          {/* generous invisible hit target: the craft themselves are a few pixels wide from the establishing view */}
          <mesh><sphereGeometry args={[c.model === "station" ? 4.5 : 3.6, 8, 6]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
        </group>
      ))}
      <Astronaut />
      <Birds />
      <AscentClouds />
    </>
  );
}
