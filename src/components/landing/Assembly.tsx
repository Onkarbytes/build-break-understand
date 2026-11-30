"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage from "@/components/lab/stage/Stage";
import { PartMeshes, useProbePart } from "@/components/lab/stage/useProbePart";
import { BRAND } from "@/lib/brand";
import { MODULES } from "@/lib/probe";
import type { PartKey } from "@/lib/probeParts";
import AssemblyBackdrop from "./AssemblyBackdrop";
import { S } from "./state";

/*
 * Assembly: the six probe modules drift in loose formation, then lock into place one by one as you scroll.
 * The section opens as a small framed figure that grows to fill the screen.
 */

const STEPS: { keys: PartKey[]; from: [number, number, number]; rot: [number, number, number] }[] = [
  { keys: ["bus", "telescope"], from: [-1.2, 0.6, -3], rot: [0.6, 1.2, 0.2] },
  { keys: ["propulsion"], from: [3.5, -5.5, 1.5], rot: [1.4, 0.3, -0.8] },
  // (the two that start left of the probe stay clear of the copy column in landscape)
  { keys: ["boom"], from: [-4.2, -3.4, -4], rot: [-0.7, 2.1, 0.5] },
  { keys: ["arrays"], from: [7, 3.5, -5], rot: [0.4, -1.6, 1.1] },
  { keys: ["rtg", "mounts"], from: [-3.8, 4.8, 2], rot: [2.2, 0.4, -0.6] },
  { keys: ["antenna"], from: [2.5, 6.5, 2.5], rot: [-1.1, 0.9, 1.7] },
];
const START = 0.1, SPAN = 0.12, GAP = 0.13;
/**
 * Shared between the DOM scroll loop and the 3D frame loop. spread scales how far unplaced parts drift:
 * half in portrait, so parts in flight stay below the heading.
 */
const ASM = { f: 0, spread: 1 };
const window01 = (i: number) => Math.min(1, Math.max(0, (ASM.f - (START + i * GAP)) / SPAN));
const Y = new THREE.Vector3(0, 1, 0);
/** Ease-out with a small overshoot (back-out), so a part slightly passes its slot and settles into it. */
const settle = (t: number) => { const c = 1.25, x = t - 1; return 1 + (c + 1) * x * x * x + c * x * x; };
const SIGNAL = new THREE.Color(BRAND.signal);

/**
 * Per-instance material polish. Each Step builds its own copies of the probe materials, so tuning them here
 * leaves the landing and the lab pages untouched.
 */
function polish(mats: ReturnType<typeof useProbePart>["mats"]) {
  const white = mats.white as THREE.MeshPhysicalMaterial | undefined;
  if (white) {
    // the dish: a soft cool sheen toward the rim and a clearcoat that picks up the studio softboxes
    white.color.set("#d9d5cb"); white.roughness = 0.3; white.clearcoat = 0.8; white.clearcoatRoughness = 0.16;
    white.sheen = 0.4; white.sheenRoughness = 0.4; white.sheenColor = new THREE.Color("#bcd2ff");
    white.envMapIntensity = 0.7;
  }
  const cells = mats.cells as THREE.MeshPhysicalMaterial | undefined;
  if (cells) { cells.envMapIntensity = 2.4; cells.roughness = 0.14; cells.clearcoatRoughness = 0.03; }
  const gold = mats.gold as THREE.MeshPhysicalMaterial | undefined;
  if (gold) gold.envMapIntensity = 1.5;
  const bell = mats.bell as THREE.MeshStandardMaterial | undefined;
  if (bell) {
    // engine bell: the heat tint glows (above the bloom threshold where it is hottest)
    bell.emissive = new THREE.Color("#ff7a2e"); bell.emissiveMap = bell.map; bell.emissiveIntensity = 1.6;
  }
}

function Step({ i }: { i: number }) {
  const part = useProbePart(STEPS[i].keys);
  useMemo(() => polish(part.mats), [part.mats]);
  const g = useRef<THREE.Group>(null);
  const v = useRef(new THREE.Vector3());
  const st = useRef({ sm: -1, locked: false, flashT: 9 });
  useFrame(({ clock }, rawDt) => {
    const el = g.current;
    if (!el) return;
    const dt = Math.min(rawDt, 1 / 30), s = st.current, target = window01(i);
    // damped toward the scroll target, so wheel steps glide instead of jumping
    if (s.sm < 0 && target > 0.985) s.locked = true; // already assembled when the stage mounts: no flash
    s.sm = S.reduced || s.sm < 0 ? target : s.sm + (target - s.sm) * (1 - Math.exp(-dt * 6));
    if (Math.abs(target - s.sm) < 1e-4) s.sm = target;
    const p = settle(s.sm), r = 1 - Math.pow(1 - s.sm, 3), drift = 1 - Math.min(1, s.sm);
    const time = S.reduced ? 0 : clock.elapsedTime, step = STEPS[i];
    // unplaced parts circle together as one loose formation; on the way in they overshoot a touch and settle
    v.current.set(...step.from).applyAxisAngle(Y, time * 0.12).multiplyScalar((1 - p) * ASM.spread);
    v.current.y += Math.sin(time * 0.8 + i) * 0.25 * drift * ASM.spread;
    el.position.copy(v.current);
    const wob = Math.sin(time * 0.5 + i) * 0.15 * drift;
    el.rotation.set(step.rot[0] * (1 - r) + wob, step.rot[1] * (1 - r), step.rot[2] * (1 - r));

    // blueprint edges only while a part is in flight; on lock a short blue flash, then gone
    if (!s.locked && s.sm > 0.985) { s.locked = true; s.flashT = 0; }
    else if (s.locked && s.sm < 0.9) s.locked = false;
    s.flashT += dt;
    const flash = s.locked && !S.reduced ? Math.exp(-s.flashT * 5.5) : 0;
    const flight = s.locked ? 0 : 0.55 * Math.pow(1 - s.sm, 0.5);
    part.edgeMat.opacity = Math.min(1, flight + flash);
    part.edgeMat.color.copy(SIGNAL).multiplyScalar(1 + 5 * flash); // the flash runs hot enough to bloom
    el.children.forEach((c) => { if ((c as THREE.LineSegments).isLineSegments) c.visible = part.edgeMat.opacity > 0.005; });
  });
  return <group ref={g}><PartMeshes part={part} /></group>;
}

/** Tone mapping exposure for this stage only (its own canvas): a touch under 1 so the dish keeps a gradient. */
function Exposure() {
  const gl = useThree((st) => st.gl);
  useEffect(() => { gl.toneMappingExposure = 0.92; }, [gl]);
  return null;
}

/**
 * Pixel ratio, adapted like the landing's: start at 1x and step up (to at most 1.5x) only while frames hold
 * ~60 fps. On an Iris Xe at 1440x900 a full 1.5x ran this stage at ~33 fps.
 */
function AdaptiveDpr() {
  const setDpr = useThree((st) => st.setDpr);
  const cap = typeof window === "undefined" ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  useEffect(() => { setDpr(1); }, [setDpr]);
  return (
    <PerformanceMonitor
      factor={0} step={0.5} ms={250} iterations={8} flipflops={4}
      bounds={(hz) => (hz > 100 ? [70, 100] : [50, 58])}
      onChange={({ factor }) => setDpr(1 + (cap - 1) * factor)}
      onFallback={() => setDpr(1)}
    />
  );
}

function Rig() {
  const g = useRef<THREE.Group>(null);
  const rf = useRef(-1);
  const aspect = useThree((st) => st.size.width / Math.max(1, st.size.height));
  const portrait = aspect <= 1.2;
  ASM.spread = portrait ? 0.5 : 1;
  // landscape: the probe sits right of the copy column; portrait: below the heading
  const at: [number, number, number] = portrait ? [0, -2.9, 0] : [3.6, -0.3, 0];
  const aim = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    rf.current = S.reduced || rf.current < 0 ? ASM.f : rf.current + (ASM.f - rf.current) * (1 - Math.exp(-dt * 4));
    if (g.current) g.current.rotation.set(0.32, -0.6 + rf.current * 1.4 + (S.reduced ? 0 : Math.sin(clock.elapsedTime * 0.2) * 0.08), 0.06);
  });
  return (
    <>
      <Exposure />
      <AdaptiveDpr />
      <AssemblyBackdrop at={at} />
      {/* on top of the stage's warm key and cool back light: a soft warm spot for a falloff across the dish,
          a cool rim from behind to cut the silhouette out, and a weak blue bounce from below (strong blue
          below turns the gold foil green) */}
      <primitive object={aim} position={at} />
      <spotLight position={[at[0] - 7, at[1] + 8, 10]} angle={0.42} penumbra={1} intensity={300} decay={2} distance={50} color="#ffe2bd" target={aim} />
      <directionalLight position={[at[0] + 3, at[1] + 5, -10]} intensity={2.4} color="#c4d8ff" />
      <hemisphereLight args={["#000000", "#2b4a80", 0.3]} />
      <group ref={g} position={at}>{STEPS.map((_, i) => <Step key={i} i={i} />)}</group>
    </>
  );
}

export default function Assembly() {
  const sec = useRef<HTMLElement>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const count = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0, on = false;
    const tick = () => {
      const el = sec.current;
      if (el) {
        const r = el.getBoundingClientRect(), vh = window.innerHeight;
        // frame grows from a figure to full bleed as the section arrives, then the scroll drives assembly
        const z = S.reduced ? 0 : Math.min(1, Math.max(0, r.top / vh));
        el.style.setProperty("--z", z.toFixed(4));
        ASM.f = S.reduced ? 1 : Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh)));
        let n = 0;
        items.current.forEach((li, i) => { const done = window01(i) >= 1; if (done) n++; li?.classList.toggle("on", done); });
        if (count.current) count.current.textContent = String(n).padStart(2, "0");
      }
      if (on) raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(tick); }, { rootMargin: "100px" });
    if (sec.current) io.observe(sec.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section className="asm" ref={sec} aria-labelledby="asm-h">
      <div className="asm-pin">
        <div className="asm-frame">
          <Stage label="The six probe modules drifting together, then locking into place one by one." camera={[0, 0.6, 15]} fov={34} parallax={0.5} bloom={0.9} threshold={1} fit={(a) => (a < 0.8 ? 25 : a < 1.2 ? 19 : 15)}>
            <Rig />
          </Stage>
          <span className="fig" aria-hidden="true">Fig. 01 · Assembly</span>
        </div>
        <div className="asm-copy">
          <span className="eyebrow">Assembly</span>
          <h2 id="asm-h">Every part<br />has a place.</h2>
          <ol>
            {MODULES.map((m, i) => (
              <li key={m.part} ref={(el) => { items.current[i] = el; }}>
                <span className="pn">{m.part}</span><span className="sn">{m.section}</span><i aria-hidden="true">In place</i>
              </li>
            ))}
          </ol>
          {/* "in place", not "locked": the council read "Locked" as "this door is closed" */}
          <span className="asm-n"><span ref={count}>00</span> / 06 in place</span>
        </div>
      </div>
    </section>
  );
}
