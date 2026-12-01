"use client";

import { tier } from "@/lib/perf";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { buildTerrain, heightAt, placeCityLights, ORBIT_RADIUS, ORBIT_U, ORBIT_V, PLANET_RADIUS, placeClouds, placeTrees, radiusAt } from "@/lib/planet";
import { clamp01, smooth, TAU } from "@/lib/random";
import { BRAND } from "@/lib/brand";
import { S } from "../state";
import { cloudShade } from "./cloudShade";

const UP = new THREE.Vector3(0, 1, 0);

const DAY = "vec3(0.35, 0.78, 1.0)", DUSK = "vec3(1.0, 0.48, 0.22)";

/**
 * Outer glow shell (back faces). Brightness comes from how low each view ray skims the planet,
 * so the limb reads correctly both from far away and from low orbit. Bright on the day side,
 * orange along the terminator, faint at night.
 */
const atmosphereShader = {
  vertexShader: /* glsl */ `
    varying vec3 vWp;
    void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
  fragmentShader: /* glsl */ `
    uniform float uGlow; uniform vec3 uSun; uniform vec3 uCenter; uniform float uR; uniform float uOuter; varying vec3 vWp;
    void main() {
      vec3 rd = normalize(vWp - cameraPosition);
      vec3 cp = cameraPosition + rd * max(dot(uCenter - cameraPosition, rd), 0.0);
      float d = length(cp - uCenter);
      float h = clamp((uOuter - d) / (uOuter - uR), 0.0, 1.0);
      vec3 n = (cp - uCenter) / max(d, 1e-3);
      float s = dot(n, uSun);
      vec3 col = mix(${DUSK}, ${DAY}, smoothstep(-0.05, 0.4, s));
      gl_FragColor = vec4(col * pow(h, 3.2) * uGlow * 1.25 * (0.03 + smoothstep(-0.4, 0.3, s)), 1.0);
    }`,
};

const surfaceVertex = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vV;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal); vW = normalize(mat3(modelMatrix) * normal); vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`;

/** Thin haze on the disc itself (front faces): the soft blue limb you see on photos from orbit. */
const hazeShader = {
  vertexShader: surfaceVertex,
  fragmentShader: /* glsl */ `
    uniform float uGlow; uniform vec3 uSun; varying vec3 vN; varying vec3 vW; varying vec3 vV;
    void main() {
      float f = pow(1.0 - max(dot(vN, normalize(vV)), 0.0), 3.0);
      float s = dot(vW, uSun);
      float dusk = exp(-pow((s - 0.02) / 0.1, 2.0));
      vec3 col = mix(${DAY}, ${DUSK}, dusk * 0.85);
      gl_FragColor = vec4(col * (f * 0.45 + 0.025) * smoothstep(-0.12, 0.3, s) * uGlow, 1.0);
    }`,
};

/** Settlement lights that only switch on past the terminator, and only on the side facing the camera. */
const cityShader = {
  vertexShader: /* glsl */ `
    uniform vec3 uSun; uniform vec3 uCenter; uniform float uPx; uniform float uTime;
    attribute float aSize; attribute float aSeed;
    varying float vA; varying vec3 vC;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vec3 n = normalize(wp.xyz - uCenter);
      float night = 1.0 - smoothstep(-0.28, -0.04, dot(n, uSun));
      float facing = smoothstep(0.0, 0.3, dot(n, normalize(cameraPosition - wp.xyz)));
      vA = night * facing * (0.8 + 0.2 * sin(uTime * 1.7 + aSeed * 60.0));
      vC = aSeed > 0.93 ? vec3(0.45, 0.66, 1.0) : mix(vec3(1.0, 0.62, 0.28), vec3(1.0, 0.86, 0.6), aSeed);
      vec4 mv = viewMatrix * wp;
      gl_PointSize = clamp(aSize * uPx * 520.0 / -mv.z, 1.5 * uPx, 9.0 * uPx);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying float vA; varying vec3 vC;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.0, d);
      if (vA * a < 0.003) discard;
      gl_FragColor = vec4(vC * a * vA * 2.2, 1.0);
    }`,
};

/** Stylised low-poly world: terrain, water, trees, clouds, atmosphere, a ground station, and the orbit path. */
export default function Planet() {
  // lite devices get the phone-sized planet (fewer trees, clouds and lights, a coarser sea)
  const small = typeof window !== "undefined" && (Math.min(window.innerWidth, window.innerHeight) < 700 || tier() === "lite");
  const world = useRef<THREE.Group>(null);
  const spinner = useRef<THREE.Group>(null);
  const clouds = useRef<THREE.Group>(null);
  const atmo = useRef<THREE.Mesh>(null);
  const haze = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Line>(null);
  const station = useRef<THREE.Group>(null);
  const trees = useRef<THREE.InstancedMesh>(null);
  const puffs = useRef<THREE.InstancedMesh>(null);

  const terrain = useMemo(() => buildTerrain(small ? 36 : 60), [small]);
  const treeData = useMemo(() => placeTrees(small ? 500 : 1100), [small]);
  const cloudData = useMemo(() => placeClouds(small ? 34 : 60), [small]);
  const stationPose = useMemo(() => {
    const dir = treeData.land[0] ?? new THREE.Vector3(0, 0.3, 1).normalize();
    return { q: new THREE.Quaternion().setFromUnitVectors(UP, dir), p: dir.clone().multiplyScalar(radiusAt(heightAt(dir.x, dir.y, dir.z)) - 0.1) };
  }, [treeData]);
  const ringObj = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 256; i++) { const a = (i / 256) * TAU; pts.push(ORBIT_U.clone().multiplyScalar(Math.cos(a) * ORBIT_RADIUS).addScaledVector(ORBIT_V, Math.sin(a) * ORBIT_RADIUS)); }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xe9e7e0, dashSize: 1.2, gapSize: 1.6, transparent: true, opacity: 0.35 }));
    line.computeLineDistances();
    return line;
  }, []);
  const link = useMemo(() => {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: BRAND.signal, transparent: true, opacity: 0 }));
    l.frustumCulled = false;
    return l;
  }, []);
  const atmoMat = useMemo(() => new THREE.ShaderMaterial({ ...atmosphereShader, uniforms: { uGlow: { value: 0.9 }, uSun: { value: S.sunDir }, uCenter: { value: S.planetPos }, uR: { value: PLANET_RADIUS * 1.0 }, uOuter: { value: PLANET_RADIUS * 1.2 } }, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  const hazeMat = useMemo(() => new THREE.ShaderMaterial({ ...hazeShader, uniforms: { uGlow: { value: 1 }, uSun: { value: S.sunDir } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  const cities = useMemo(() => {
    const d = placeCityLights(small ? 140 : 280), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(d.pos, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(d.size, 1));
    g.setAttribute("aSeed", new THREE.BufferAttribute(d.seed, 1));
    const m = new THREE.ShaderMaterial({
      ...cityShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uSun: { value: S.sunDir }, uCenter: { value: S.planetPos }, uPx: { value: 1 }, uTime: { value: 0 } },
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    return pts;
  }, [small]);
  const ocean = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: 0x1764d8, transparent: true, opacity: 0.62, roughness: 0.3, metalness: 0, specularIntensity: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.3,
  }), []);

  useLayoutEffect(() => {
    const t = trees.current, c = puffs.current;
    if (t) { treeData.matrices.forEach((m, i) => { t.setMatrixAt(i, m); t.setColorAt(i, treeData.colors[i]); }); t.count = treeData.matrices.length; t.instanceMatrix.needsUpdate = true; if (t.instanceColor) t.instanceColor.needsUpdate = true; }
    if (c) { cloudData.forEach((m, i) => c.setMatrixAt(i, m)); c.count = cloudData.length; c.instanceMatrix.needsUpdate = true; }
  }, [treeData, cloudData]);

  const tmp = useMemo(() => ({ w: new THREE.Vector3(), n: new THREE.Vector3(), d: new THREE.Vector3() }), []);
  // easter egg: knock on the ground station five times
  const knocks = useRef<number[]>([]);
  const knock = (e: { delta: number; stopPropagation: () => void }) => {
    if (e.delta > 6 || S.prog > 0.03 || S.introOn) return;
    e.stopPropagation();
    const now = performance.now();
    knocks.current = [...knocks.current.filter((k) => now - k < 3000), now];
    S.uplinkBurst = 1;
    if (knocks.current.length >= 5) { knocks.current = []; S.egg("station"); }
  };

  useFrame(({ gl }, dt) => {
    const z = S.zoom;
    const cu = (cities.material as THREE.ShaderMaterial).uniforms;
    cu.uTime.value = S.simT; cu.uPx.value = gl.getPixelRatio();
    world.current?.position.copy(S.planetPos);
    atmo.current?.position.copy(S.planetPos);
    haze.current?.position.copy(S.planetPos);
    ring.current?.position.copy(S.planetPos);
    if (spinner.current) { spinner.current.rotation.y = S.spin.y; spinner.current.rotation.x = S.spin.x; }
    if (clouds.current) clouds.current.rotation.y += Math.min(dt, 1 / 30) * 0.012;
    atmoMat.uniforms.uGlow.value = 0.95 - 0.25 * z;
    // opening shot: a broader, softer sun glint on the water (the sharp one bloomed into a white blob at dawn)
    const soft = S.introOn ? 1 - smooth(clamp01((S.intro - 0.35) / 0.4)) : 0;
    ocean.roughness = 0.3 + 0.24 * soft;
    ocean.clearcoat = Math.max(0.01, 0.25 * (1 - soft)); // never 0: crossing 0 recompiles the program
    ocean.specularIntensity = 0.45 - 0.2 * soft;
    (ringObj.material as THREE.LineDashedMaterial).opacity = 0.35 * (1 - z);

    // uplink: line of sight from the ground station to the probe at the origin
    if (station.current) {
      station.current.getWorldPosition(tmp.w);
      tmp.n.copy(tmp.w).sub(S.planetPos).normalize();
      const los = tmp.n.dot(tmp.d.copy(tmp.w).negate().normalize()) > 0.05;
      const pos = link.geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(0, tmp.w.x, tmp.w.y, tmp.w.z); pos.needsUpdate = true;
      S.uplinkBurst = Math.max(0, S.uplinkBurst - Math.min(dt, 1 / 30) * 1.5);
      (link.material as THREE.LineBasicMaterial).opacity = los ? Math.min(1, (0.5 + 0.4 * Math.sin(S.simT * 6)) * (1 - z) + S.uplinkBurst) : 0;
      const label = S.uplinkBurst > 0.02 ? "ping" : los ? "locked" : "no line of sight";
      if (S.dom.link && S.dom.link.textContent !== label) S.dom.link.textContent = label;
    }
  });

  return (
    <>
      <group ref={world}>
        <group ref={spinner}>
          <mesh geometry={terrain}>
            <meshStandardMaterial vertexColors flatShading roughness={0.9} metalness={0} />
          </mesh>
          <mesh material={ocean}>
            <sphereGeometry args={[PLANET_RADIUS * 1.004, small ? 96 : 160, small ? 64 : 110]} />
          </mesh>
          <primitive object={cities} />
          <instancedMesh ref={trees} args={[undefined, undefined, treeData.matrices.length]}>
            <icosahedronGeometry args={[1, 0]} />
            <meshStandardMaterial flatShading roughness={0.85} />
          </instancedMesh>
          <group ref={clouds}>
            <instancedMesh ref={puffs} args={[undefined, undefined, cloudData.length]}>
              {/* rounder puffs (finer facets, still flat-shaded to match the low-poly world); cloudShade keeps the
                  dusk side from reading as grey rock during the dive */}
              <icosahedronGeometry args={[1, 2]} />
              <meshStandardMaterial color={0xffffff} flatShading roughness={1} transparent opacity={0.94} onBeforeCompile={cloudShade} />
            </instancedMesh>
          </group>
          <group ref={station} position={stationPose.p} quaternion={stationPose.q} onClick={knock}>
            <mesh position={[0, 0.4, 0]}><boxGeometry args={[1.6, 0.8, 1.6]} /><meshStandardMaterial color={0xe9e7e0} flatShading roughness={0.6} /></mesh>
            <mesh position={[0, 1.4, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[1.1, 0.6, 10, 1, true]} /><meshStandardMaterial color={0xe9e7e0} flatShading roughness={0.6} side={THREE.DoubleSide} /></mesh>
            <mesh position={[0, 2.1, 0]}><sphereGeometry args={[0.35, 10, 8]} /><meshBasicMaterial color={BRAND.signal} /></mesh>
            <mesh position={[0, 1.2, 0]}><sphereGeometry args={[3, 8, 6]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
          </group>
        </group>
      </group>
      <mesh ref={atmo} material={atmoMat}><sphereGeometry args={[PLANET_RADIUS * 1.2, 96, 64]} /></mesh>
      <mesh ref={haze} material={hazeMat}><sphereGeometry args={[PLANET_RADIUS * 1.035, 128, 96]} /></mesh>
      <primitive ref={ring} object={ringObj} />
      <primitive object={link} />
    </>
  );
}
