"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { PTR, prefersReduced } from "./Stage";
import { PartMeshes, useProbePart } from "./useProbePart";

/* About: the real bus, turning to present whichever face (discipline) is selected. */

/** Face centres of the hex bus, in degrees around y (x = cos, z = sin), in the order the disciplines are listed. */
const FACE_DEG = [90, 30, 330, 270, 210, 150];

/** A face plate: thin frame, corner ticks, index number and fine scan lines, drawn on canvas. */
function plateTexture(n: number) {
  const W = 256, H = 420, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 3; g.strokeRect(10, 10, W - 20, H - 20);
  g.lineWidth = 6;
  for (const [x, y, sx, sy] of [[10, 10, 1, 1], [W - 10, 10, -1, 1], [10, H - 10, 1, -1], [W - 10, H - 10, -1, -1]]) {
    g.beginPath(); g.moveTo(x, y + 34 * sy); g.lineTo(x, y); g.lineTo(x + 34 * sx, y); g.stroke();
  }
  g.fillStyle = "rgba(255,255,255,.035)";
  for (let y = 16; y < H - 16; y += 8) g.fillRect(14, y, W - 28, 1);
  // the site's mono stack (next/font gives the family a generated name, so read it from the CSS token)
  const mono = getComputedStyle(document.documentElement).getPropertyValue("--mono").trim() || "ui-monospace, monospace";
  g.fillStyle = "rgba(255,255,255,1)"; g.font = `500 92px ${mono}`; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(String(n).padStart(2, "0"), W / 2, H / 2);
  g.font = `500 20px ${mono}`; g.fillText("FACE", W / 2, H / 2 - 74);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function Bus({ active }: { active: number }) {
  const part = useProbePart(["bus"]);
  const group = useRef<THREE.Group>(null);
  const yaw = useRef(0);
  const plates = useMemo(() => FACE_DEG.map((_, k) => {
    const mat = new THREE.MeshBasicMaterial({ map: plateTexture(k + 1), color: new THREE.Color(0x3d86ff), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    return mat;
  }), []);
  // fonts load after first paint; redraw the plates once they're ready
  useEffect(() => {
    let off = false;
    document.fonts?.ready.then(() => { if (off) return; plates.forEach((m, k) => { m.map?.dispose(); m.map = plateTexture(k + 1); m.needsUpdate = true; }); });
    return () => { off = true; plates.forEach((m) => { m.map?.dispose(); m.dispose(); }); };
  }, [plates]);

  useFrame(({ clock }, dt) => {
    const r = (FACE_DEG[active] * Math.PI) / 180;
    let target = r - Math.PI / 2;
    // shortest way round
    while (target - yaw.current > Math.PI) target -= Math.PI * 2;
    while (target - yaw.current < -Math.PI) target += Math.PI * 2;
    yaw.current += (target - yaw.current) * Math.min(1, dt * (prefersReduced() ? 60 : 3.2));
    const g = group.current; if (!g) return;
    const t = clock.elapsedTime;
    g.rotation.set(0.32 + PTR.y * 0.08 + Math.sin(t * 0.6) * 0.015, yaw.current + PTR.x * 0.18, 0);
    g.position.y = Math.sin(t * 0.8) * 0.03;
    plates.forEach((m, k) => {
      const on = k === active ? 1 : 0, want = on ? 0.95 + Math.sin(t * 6) * 0.05 : 0.1;
      m.opacity += (want - m.opacity) * Math.min(1, dt * 5);
      m.color.setRGB(0.2 + on * 0.25, 0.45 + on * 0.3, 1.2 + on * 0.9);
    });
  });

  return (
    <group ref={group}>
      <PartMeshes part={part} />
      {FACE_DEG.map((d, k) => {
        const r = (d * Math.PI) / 180, c = 0.672;
        return <mesh key={k} position={[Math.cos(r) * c, -0.02, Math.sin(r) * c]} rotation={[0, Math.PI / 2 - r, 0]} material={plates[k]}><planeGeometry args={[0.6, 0.98]} /></mesh>;
      })}
    </group>
  );
}

export default function BusScene({ active }: { active: number }) {
  return (
    <Stage label="The probe's bus, a gold hexagonal body, turning to show the face for the selected discipline." camera={[0, 0.55, 5.3]} fov={30} bloom={0.7}>
      <Bus active={active} />
    </Stage>
  );
}
