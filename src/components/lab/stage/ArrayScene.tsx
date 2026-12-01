"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { solarCellTexture } from "@/lib/textures";
import Stage, { PTR, prefersReduced, useEnvOn } from "./Stage";
import { glowTexture } from "./useProbePart";

/* Journal: a solar-array wing where every cell is a day. Days with an entry are lit; hover to read, click to open. */

export type DayCell = { iso: string; title?: string; slug?: string; today: boolean; future: boolean };

const COLS_PER_PANEL = 7, ROWS = 7, CW = 0.168, CH = 0.232, GAP = 0.11;

/** Cell position (column = week, row = weekday) in the wing's plane. */
function cellXY(i: number, panels: number) {
  const col = Math.floor(i / ROWS), row = i % ROWS, p = Math.floor(col / COLS_PER_PANEL), c = col % COLS_PER_PANEL;
  const pw = COLS_PER_PANEL * CW, total = panels * pw + (panels - 1) * GAP;
  const x = -total / 2 + p * (pw + GAP) + (c + 0.5) * CW, y = ((ROWS - 1) / 2 - row) * CH;
  return [x, y] as const;
}

function Wing({ days, onHover, onPick }: { days: DayCell[]; onHover: (i: number | null, x: number, y: number) => void; onPick: (i: number) => void }) {
  const panels = Math.ceil(days.length / ROWS / COLS_PER_PANEL);
  const wing = useRef<THREE.Group>(null);
  const cells = useRef<THREE.InstancedMesh>(null);
  const glow = useRef<THREE.InstancedMesh>(null);
  const halo = useRef<THREE.InstancedMesh>(null);
  const hoverFrame = useRef<THREE.Mesh>(null);
  const hovered = useRef(-1);
  const intro = useRef(0);
  const { size } = useThree();
  const portrait = size.width / Math.max(1, size.height) < 1.2;

  const lit = useMemo(() => days.map((d, i) => (d.slug ? i : -1)).filter((i) => i >= 0), [days]);
  const todayIdx = useMemo(() => days.findIndex((d) => d.today), [days]);

  const mats = useMemo(() => {
    const tex = solarCellTexture(1, 1, 128, 176);
    return {
      cell: new THREE.MeshPhysicalMaterial({ map: tex, metalness: 0.35, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.2, envMapIntensity: 1.2 }),
      back: new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.6, roughness: 0.45, envMapIntensity: 0.9 }),
      frame: new THREE.MeshStandardMaterial({ color: 0xa3a9b0, metalness: 1, roughness: 0.3, envMapIntensity: 1.2 }),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.1, 4.0), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      halo: new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(0.25, 0.55, 2.2), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      ring: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2), toneMapped: false }),
      hover: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.8, 2.6), toneMapped: false }),
    };
  }, []);
  useEnvOn(useMemo(() => [mats.cell, mats.back, mats.frame], [mats]));
  const frameGeo = useMemo(() => {
    // a square outline as four thin bars, for "today" and the hover cursor
    const w = CW * 0.98, h = CH * 0.98, t = 0.012, parts = [
      new THREE.BoxGeometry(w, t, 0.004).translate(0, h / 2, 0), new THREE.BoxGeometry(w, t, 0.004).translate(0, -h / 2, 0),
      new THREE.BoxGeometry(t, h, 0.004).translate(w / 2, 0, 0), new THREE.BoxGeometry(t, h, 0.004).translate(-w / 2, 0, 0),
    ];
    const g = new THREE.BufferGeometry(), merged = parts.map((p) => p.toNonIndexed());
    const pos = new Float32Array(merged.reduce((n, p) => n + p.attributes.position.array.length, 0)); let o = 0;
    merged.forEach((p) => { pos.set(p.attributes.position.array as Float32Array, o); o += p.attributes.position.array.length; });
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  useEffect(() => () => { Object.values(mats).forEach((m) => { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); }); frameGeo.dispose(); }, [mats, frameGeo]);

  // place instances and tint future days down
  useEffect(() => {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    days.forEach((d, i) => {
      const [x, y] = cellXY(i, panels);
      m.makeTranslation(x, y, 0.02);
      cells.current?.setMatrixAt(i, m);
      c.setScalar(d.future ? 0.32 : 1);
      cells.current?.setColorAt(i, c);
    });
    lit.forEach((i, k) => { const [x, y] = cellXY(i, panels); m.makeTranslation(x, y, 0.024); glow.current?.setMatrixAt(k, m); m.makeTranslation(x, y, 0.035); halo.current?.setMatrixAt(k, m); });
    if (halo.current) halo.current.instanceMatrix.needsUpdate = true;
    if (cells.current) { cells.current.instanceMatrix.needsUpdate = true; if (cells.current.instanceColor) cells.current.instanceColor.needsUpdate = true; }
    if (glow.current) glow.current.instanceMatrix.needsUpdate = true;
  }, [days, lit, panels]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, red = prefersReduced();
    intro.current = Math.min(1, intro.current + dt * (red ? 60 : 0.6));
    const e = 1 - Math.pow(1 - intro.current, 3);
    if (wing.current) {
      // deploys from a tight fold, then tilts toward the cursor like it's tracking the sun
      wing.current.rotation.set(-0.38 + PTR.y * 0.12 + (1 - e) * 0.9, -0.22 + PTR.x * 0.22 + (1 - e) * -0.6, portrait ? -Math.PI / 2 : 0.04);
      wing.current.scale.setScalar(0.85 + 0.15 * e);
    }
    mats.glow.opacity = 0.8 + Math.sin(t * 2.2) * 0.15; mats.halo.opacity = 0.55 + Math.sin(t * 2.2) * 0.25;
    const hf = hoverFrame.current;
    if (hf) { hf.visible = hovered.current >= 0; if (hovered.current >= 0) { const [x, y] = cellXY(hovered.current, panels); hf.position.set(x, y, 0.03); } }
  });

  const move = (ev: ThreeEvent<PointerEvent>) => {
    ev.stopPropagation();
    const i = ev.instanceId ?? -1; hovered.current = i;
    document.body.style.cursor = i >= 0 && days[i]?.slug ? "pointer" : "";
    onHover(i >= 0 ? i : null, ev.nativeEvent.clientX, ev.nativeEvent.clientY);
  };
  const leave = () => { hovered.current = -1; document.body.style.cursor = ""; onHover(null, 0, 0); };

  const pw = COLS_PER_PANEL * CW, total = panels * pw + (panels - 1) * GAP, ph = ROWS * CH;
  return (
    <group ref={wing} position={[0.15, 0.05, 0]}>
      {/* panel substrates, hinges and the yoke back to where the bus would be */}
      {Array.from({ length: panels }, (_, p) => {
        const cx = -total / 2 + p * (pw + GAP) + pw / 2;
        return (
          <group key={p}>
            <mesh position={[cx, 0, 0]} material={mats.back}><boxGeometry args={[pw + 0.04, ph + 0.05, 0.03]} /></mesh>
            {p < panels - 1 && [-1, 1].map((s) => <mesh key={s} position={[cx + pw / 2 + GAP / 2, s * ph * 0.32, 0]} material={mats.frame}><boxGeometry args={[GAP + 0.02, 0.07, 0.04]} /></mesh>)}
          </group>
        );
      })}
      <mesh position={[-total / 2 - 0.45, 0, -0.01]} rotation={[0, 0, Math.PI / 2]} material={mats.frame}><cylinderGeometry args={[0.018, 0.018, 0.9, 8]} /></mesh>
      <mesh position={[-total / 2 - 0.9, 0, -0.01]} rotation={[0, 0, Math.PI / 2]} material={mats.frame}><cylinderGeometry args={[0.07, 0.07, 0.16, 16]} /></mesh>
      <instancedMesh ref={cells} args={[undefined, undefined, days.length]} material={mats.cell} onPointerMove={move} onPointerOut={leave} onClick={(ev) => { ev.stopPropagation(); if (ev.instanceId !== undefined && days[ev.instanceId]?.slug) onPick(ev.instanceId); }}>
        <planeGeometry args={[CW * 0.94, CH * 0.94]} />
      </instancedMesh>
      {lit.length > 0 && (
        <instancedMesh ref={halo} args={[undefined, undefined, lit.length]} material={mats.halo} raycast={() => null}>
          <planeGeometry args={[CW * 3.2, CH * 2.6]} />
        </instancedMesh>
      )}
      {lit.length > 0 && (
        <instancedMesh ref={glow} args={[undefined, undefined, lit.length]} material={mats.glow} raycast={() => null}>
          <planeGeometry args={[CW * 0.94, CH * 0.94]} />
        </instancedMesh>
      )}
      {todayIdx >= 0 && <mesh geometry={frameGeo} material={mats.ring} position={[...cellXY(todayIdx, panels), 0.028]} raycast={() => null} />}
      <mesh ref={hoverFrame} geometry={frameGeo} material={mats.hover} visible={false} raycast={() => null} scale={1.08} />
    </group>
  );
}

export default function ArrayScene(props: { days: DayCell[]; onHover: (i: number | null, x: number, y: number) => void; onPick: (i: number) => void }) {
  return (
    <Stage label="A solar array wing where each cell is a day. Cells for days with a journal entry glow blue." camera={[0, 0.2, 5.2]} fov={34} glint bloom={0.9} parallax={0.2}
      fit={(a) => { const t = 2 * Math.tan((17 * Math.PI) / 180); return a < 1.2 ? Math.max(6.5 / t, 2.1 / (t * a)) : Math.max(5.2, 6.7 / (t * a)); }}>
      <Wing {...props} />
    </Stage>
  );
}
