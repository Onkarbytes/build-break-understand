"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

/** Soft radial gradient, drawn once (no assets). */
function radialTexture(inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!, grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, inner); grad.addColorStop(0.45, outer); grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Dark planet body with a blue atmospheric rim, lit from the upper left (the same light as the probe's key). */
const limbShader = {
  uniforms: { uSun: { value: new THREE.Vector3(-0.5, 0.75, 0.4).normalize() } },
  vertexShader: /* glsl */ `
    varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vW = normalize(mat3(modelMatrix) * normal);
      vN = normalize(normalMatrix * normal);
      vV = normalize(-(viewMatrix * wp).xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uSun; varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main() {
      // seen almost edge-on, so most of the visible cap is grazing: keep the glow to a thin band at the crest
      float rim = pow(1.0 - max(dot(vN, vV), 0.0), 9.0);
      float lit = smoothstep(-0.25, 0.6, dot(vW, uSun));
      vec3 body = mix(vec3(0.002, 0.003, 0.006), vec3(0.006, 0.011, 0.024), lit);
      vec3 atmo = mix(vec3(0.08, 0.18, 0.45), vec3(0.35, 0.58, 1.0), lit);
      gl_FragColor = vec4(body + atmo * rim * (0.25 + 0.75 * lit), 1.0);
      #include <colorspace_fragment>
    }`,
};

/**
 * Backdrop for the Assembly figure, with depth and no downloaded assets: a faint star field far behind,
 * a cool glow behind the probe, and the dim limb of a planet along the bottom edge (an echo of the landing).
 * The limb is placed from the camera each frame so it always sits low in frame, clear of the copy column.
 */
export default function AssemblyBackdrop({ at }: { at: [number, number, number] }) {
  const limb = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const tex = useMemo(() => radialTexture("rgba(110,140,220,0.2)", "rgba(50,74,150,0.05)"), []);
  const stars = useMemo(() => {
    const n = 900, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * 220, (Math.random() - 0.5) * 140, -60 - Math.random() * 60], i * 3);
      const b = 0.25 + Math.pow(Math.random(), 3) * 0.75, blue = Math.random() < 0.3 ? 1 : 0.85;
      col.set([b * 0.9, b * 0.93, b * blue], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, []);
  const limbMat = useMemo(() => new THREE.ShaderMaterial({ ...limbShader, uniforms: THREE.UniformsUtils.clone(limbShader.uniforms) }), []);
  useEffect(() => () => { tex.dispose(); stars.dispose(); limbMat.dispose(); }, [tex, stars, limbMat]);

  const R = 70, DEPTH = -45;
  useFrame(({ camera }) => {
    const cam = camera as THREE.PerspectiveCamera;
    // keep the limb's crest low in frame, whatever the camera distance (the sphere bulges toward the
    // camera, so its crest reads higher than its top at this depth)
    const d = cam.position.z - DEPTH, half = d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    if (limb.current) limb.current.position.set(at[0] * 0.4, cam.position.y - half * 1.02 - R, DEPTH);
    if (halo.current) halo.current.position.set(at[0], at[1] + 0.4, -14);
  });

  return (
    <>
      <points geometry={stars} frustumCulled={false}>
        <pointsMaterial vertexColors size={1.6} sizeAttenuation={false} transparent opacity={0.85} depthWrite={false} />
      </points>
      <mesh ref={halo} renderOrder={-2}>
        <planeGeometry args={[24, 24]} />
        <meshBasicMaterial map={tex} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={limb} material={limbMat}>
        <sphereGeometry args={[R, 96, 64]} />
      </mesh>
    </>
  );
}
