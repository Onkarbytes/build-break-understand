"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import Stage from "@/components/lab/stage/Stage";
import { PartMeshes, useProbePart } from "@/components/lab/stage/useProbePart";
import { MODULES } from "@/lib/probe";
import type { PartKey } from "@/lib/probeParts";
import { S } from "./state";

/*
 * Assembly: the six probe modules drift in loose formation, then lock into place one by one as you scroll.
 * The section opens as a small framed figure that grows to fill the screen.
 */

const STEPS: { keys: PartKey[]; from: [number, number, number]; rot: [number, number, number] }[] = [
  { keys: ["bus", "telescope"], from: [-1.2, 0.6, -3], rot: [0.6, 1.2, 0.2] },
  { keys: ["propulsion"], from: [3.5, -5.5, 1.5], rot: [1.4, 0.3, -0.8] },
  { keys: ["boom"], from: [-6, -2.5, -4], rot: [-0.7, 2.1, 0.5] },
  { keys: ["arrays"], from: [7, 3.5, -5], rot: [0.4, -1.6, 1.1] },
  { keys: ["rtg", "mounts"], from: [-5.5, 4.5, 3], rot: [2.2, 0.4, -0.6] },
  { keys: ["antenna"], from: [2.5, 6.5, 2.5], rot: [-1.1, 0.9, 1.7] },
];
const START = 0.1, SPAN = 0.12, GAP = 0.13;
/** Shared between the DOM scroll loop and the 3D frame loop. */
const ASM = { f: 0 };
const window01 = (i: number) => Math.min(1, Math.max(0, (ASM.f - (START + i * GAP)) / SPAN));

function Step({ i }: { i: number }) {
  const part = useProbePart(STEPS[i].keys);
  const g = useRef<THREE.Group>(null);
  const v = useRef(new THREE.Vector3());
  useFrame(({ clock }) => {
    const el = g.current;
    if (!el) return;
    const t = window01(i), e = 1 - Math.pow(1 - t, 3), s = STEPS[i], time = S.reduced ? 0 : clock.elapsedTime;
    // unplaced parts circle together as one loose formation
    v.current.set(...s.from).applyAxisAngle(Y, time * 0.12).multiplyScalar(1 - e);
    v.current.y += Math.sin(time * 0.8 + i) * 0.25 * (1 - e);
    el.position.copy(v.current);
    el.rotation.set(s.rot[0] * (1 - e) + Math.sin(time * 0.5 + i) * 0.15 * (1 - e), s.rot[1] * (1 - e), s.rot[2] * (1 - e));
    // blueprint edges glow while a part is in flight, flare as it locks, then settle
    const lock = t >= 1 ? Math.exp(-(ASM.f - (START + i * GAP + SPAN)) * 40) : 0;
    part.edgeMat.opacity = 0.12 + 0.5 * (1 - e) + 0.9 * lock;
  });
  return <group ref={g}><PartMeshes part={part} /></group>;
}
const Y = new THREE.Vector3(0, 1, 0);

function Rig() {
  const g = useRef<THREE.Group>(null);
  const aspect = useThree((st) => st.size.width / Math.max(1, st.size.height));
  // landscape: the probe sits right of the copy column; portrait: below the heading
  useFrame(({ clock }) => {
    if (g.current) g.current.rotation.set(0.32, -0.6 + ASM.f * 1.4 + (S.reduced ? 0 : Math.sin(clock.elapsedTime * 0.2) * 0.08), 0.06);
  });
  return <group ref={g} position={aspect > 1.2 ? [3.6, -0.3, 0] : [0, -2.4, 0]}>{STEPS.map((_, i) => <Step key={i} i={i} />)}</group>;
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
          <Stage label="The six probe modules drifting together, then locking into place one by one." camera={[0, 0.6, 15]} fov={34} parallax={0.5} fit={(a) => (a < 0.8 ? 25 : a < 1.2 ? 19 : 15)}>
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
                <span className="pn">{m.part}</span><span className="sn">{m.section}</span><i aria-hidden="true">Locked</i>
              </li>
            ))}
          </ol>
          <span className="asm-n"><span ref={count}>00</span> / 06 locked</span>
        </div>
      </div>
    </section>
  );
}
