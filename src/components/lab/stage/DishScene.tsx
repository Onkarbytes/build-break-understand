"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { PTR, prefersReduced } from "./Stage";
import { glowTexture, PartMeshes, useProbePart } from "./useProbePart";

/* Contact: the high-gain antenna on a gimbal. It tracks the cursor, and locks a beam on when a channel is chosen. */

const Y = new THREE.Vector3(0, 1, 0);

function Starfield() {
  const pts = useMemo(() => {
    const n = 900, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 30, s = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(a) * s * r; pos[i * 3 + 1] = u * r; pos[i * 3 + 2] = -Math.abs(Math.sin(a) * s * r) - 10;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return { geo, mat: new THREE.PointsMaterial({ size: 0.12, color: 0xcfd8e8, transparent: true, opacity: 0.75, depthWrite: false, sizeAttenuation: true }) };
  }, []);
  useEffect(() => () => { pts.geo.dispose(); pts.mat.dispose(); }, [pts]);
  return <points geometry={pts.geo} material={pts.mat} />;
}

function Dish({ locked }: { locked: boolean }) {
  const part = useProbePart(["antenna"]);
  const gimbal = useRef<THREE.Group>(null);
  const lock = useRef(0);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const beam = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uL: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `varying vec2 vUv; varying float vF;
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal);
        vF = abs(dot(n, normalize(cameraPosition - wp.xyz))); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `uniform float uT, uL; varying vec2 vUv; varying float vF;
      void main(){
        float s = vUv.y;                                         // 0 at the feed (cylinder bottom)
        float pulses = pow(0.5 + 0.5 * sin(s * 40.0 - uT * 9.0), 6.0);
        float body = pow(vF, 1.6);
        float fade = smoothstep(0.0, 0.03, s) * (1.0 - s);
        float a = fade * body * (0.12 + uL * (0.55 + pulses * 1.4));
        gl_FragColor = vec4(mix(vec3(0.25, 0.55, 2.0), vec3(1.2, 1.5, 2.4), pulses * uL) * a, 1.0);
      }`,
  }), []);
  const feedGlow = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0.5, 0.9, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }), []);
  const pylon = useMemo(() => new THREE.MeshStandardMaterial({ color: 0x2b3035, metalness: 0.85, roughness: 0.4 }), []);
  useEffect(() => () => { beam.dispose(); feedGlow.dispose(); pylon.dispose(); }, [beam, feedGlow, pylon]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, red = prefersReduced();
    lock.current += ((locked ? 1 : 0) - lock.current) * Math.min(1, dt * 4);
    // aim: toward the cursor in front of the dish; idles with a slow search pattern
    const idle = red ? 0 : 1;
    dir.set(-2.2 + PTR.x * 1.6 + Math.sin(t * 0.4) * 0.25 * idle * (1 - lock.current), 1.5 + PTR.y * 1.1 + Math.cos(t * 0.33) * 0.2 * idle * (1 - lock.current), 0.9 + PTR.x * 0.6).normalize();
    q.setFromUnitVectors(Y, dir);
    gimbal.current?.quaternion.slerp(q, Math.min(1, dt * (locked ? 6 : 2.4)));
    beam.uniforms.uT.value = t; beam.uniforms.uL.value = lock.current;
    feedGlow.opacity = 0.35 + lock.current * 0.65;
  });

  return (
    <group position={[0, -0.25, 0]}>
      {/* pedestal: fixed column with a yoke; the dish rides the gimbal at its top */}
      <mesh position={[0, -2.2, -0.3]} material={pylon}><cylinderGeometry args={[0.1, 0.18, 4, 20]} /></mesh>
      <mesh position={[0, -0.18, -0.3]} material={pylon}><sphereGeometry args={[0.16, 24, 16]} /></mesh>
      <group position={[0, -0.05, -0.3]} ref={gimbal}>
        <group position={[0, -0.6, 0]}>
          <PartMeshes part={part} />
          <sprite position={[0, 1.73, 0]} scale={[0.6, 0.6, 1]} material={feedGlow} />
          <mesh position={[0, 1.73 + 7, 0]} material={beam}><cylinderGeometry args={[1.6, 0.12, 14, 40, 1, true]} /></mesh>
        </group>
      </group>
    </group>
  );
}

export default function DishScene({ locked }: { locked: boolean }) {
  return (
    <Stage label="The probe's high-gain antenna on a gimbal. It turns to follow the cursor and sends a beam when a channel is chosen." camera={[1.2, 0.2, 6.4]} fov={36} bloom={0.9} parallax={0.2}
      fit={(a) => (a < 1.1 ? Math.max(6.4, 1.9 / (Math.tan((18 * Math.PI) / 180) * a)) : 6.4)}>
      <Starfield />
      <Dish locked={locked} />
    </Stage>
  );
}
