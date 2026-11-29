"use client";

import { useMemo } from "react";
import * as THREE from "three";

/** Static deep field far behind everything. */
export default function Stars({ count = 3500 }: { count?: number }) {
  const geo = useMemo(() => {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(700 + Math.random() * 200);
      const b = 0.15 + Math.pow(Math.random(), 4) * 0.75, tint = Math.random();
      pos.set([v.x, v.y, v.z], i * 3);
      col.set([b * (tint < 0.1 ? 0.8 : 1), b, b * (tint > 0.85 ? 1.25 : 1)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, [count]);
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial size={1.6} sizeAttenuation={false} vertexColors transparent depthWrite={false} />
    </points>
  );
}
