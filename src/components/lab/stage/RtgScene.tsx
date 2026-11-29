"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Stage, { PTR, prefersReduced } from "./Stage";
import { PartMeshes, useProbePart } from "./useProbePart";

/*
 * Prometheus: the RTG power core, cut away to show a stack of fuel pellets and a swarm of particles
 * circling inside. Bring the cursor close and it heats: the swarm speeds up, the pellets go white,
 * and particles start escaping as sparks that cool to embers. Click to ignite a flare.
 * It's an illustration with a toy particle model, not a physical simulation.
 */

/** 0..1, read by the DOM readout. */
export const HEAT = { v: 0 };
/** Bumped by the page on click / tap; the scene fires a flare on each new value. */
export const IGNITE = { n: 0 };
export const PARTICLES = 6000;

const PVERT = /* glsl */ `
  uniform float uT, uH, uF, uLen, uR, uPx;
  uniform vec3 uC, uA, uU, uV;
  attribute vec4 aS; attribute vec2 aE;
  varying vec3 vCol; varying float vA;
  void main(){
    float ph = aS.x, hh = aS.y, rr = aS.z, sp = aS.w, esc = aE.x, k = aE.y;
    // inside the core: a helix around the axis, faster and wider when hot
    float spin = uT * (0.5 + 2.8 * uH) * sp / (0.35 + rr);
    float ang = ph + spin;
    float h = hh * uLen + sin(uT * sp * 1.3 + ph * 3.0) * 0.05;
    float rad = uR * (0.15 + 0.8 * rr) * (1.0 + 0.3 * uH);
    vec3 radial = uU * cos(ang) + uV * sin(ang);
    vec3 p = uC + uA * h + radial * rad;
    // flare: everything is thrown outward for a moment
    p += radial * uF * (0.35 + rr) * 1.1;
    vec3 col = mix(vec3(0.2, 0.5, 2.0), vec3(1.2, 1.6, 2.6), uH * 0.8 + rr * 0.2);
    float alpha = 0.12 + 0.16 * uH, size = 0.8;
    // escaping: the hotter it is, the more of the swarm leaks out, rising and cooling from white to ember
    float leak = 0.02 + 0.3 * uH * uH + 0.45 * uF;
    if (esc < leak) {
      float life = fract(k + uT * (0.18 + 0.35 * sp) * (0.5 + uH));
      float l2 = life * life;
      vec3 up = vec3(0.0, 1.0, 0.0);
      vec3 sw = vec3(sin(uT * 1.7 + ph * 5.0 + life * 9.0), cos(uT * 1.3 + ph * 3.0 + life * 7.0), sin(uT * 2.1 + ph * 4.0)) * 0.22 * life;
      p += radial * (life * (0.5 + 0.9 * uH)) + up * (l2 * (1.6 + 1.4 * uH)) + sw;
      vec3 hot = vec3(1.6, 1.7, 2.2), gold = vec3(2.4, 1.3, 0.45), ember = vec3(1.3, 0.28, 0.05);
      col = mix(hot, gold, smoothstep(0.05, 0.35, life));
      col = mix(col, ember, smoothstep(0.35, 0.85, life));
      alpha = 0.75 * (1.0 - smoothstep(0.55, 1.0, life)) * smoothstep(0.0, 0.05, life);
      size = 1.25 - life;
    }
    vCol = col; vA = alpha;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_PointSize = uPx * (0.6 + 0.8 * fract(k * 7.31)) * size / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const PFRAG = /* glsl */ `
  varying vec3 vCol; varying float vA;
  void main(){
    vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0;
    float a = exp(-d * 3.0) * vA;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vCol * a, 1.0);
  }`;

function shellMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uO: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: /* glsl */ `varying float vF; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal);
      vF = 1.0 - abs(dot(n, normalize(cameraPosition - w.xyz))); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uO; varying float vF; void main(){ gl_FragColor = vec4(vec3(2.6, 1.4, 0.5) * pow(vF, 4.0) * uO, 1.0); }`,
  });
}

function Rtg() {
  const part = useProbePart(["rtg"]);
  const { gl, size } = useThree();
  const orient = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const shell = useRef<THREE.Mesh>(null);
  const st = useRef({ heat: 0, flare: 0, flareAt: -99, n: IGNITE.n });

  // cut-away: two world-space planes; with clipIntersection only the wedge facing the viewer is removed
  const planes = useMemo(() => [new THREE.Plane(), new THREE.Plane()], []);
  useEffect(() => {
    gl.localClippingEnabled = true;
    for (const m of [...Object.values(part.mats), part.edgeMat]) { m.clippingPlanes = planes; m.clipIntersection = true; m.needsUpdate = true; }
  }, [gl, part, planes]);

  const pellet = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.7, 2.0), toneMapped: false }), []);
  const shellMat = useMemo(shellMaterial, []);
  const swarm = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const s = new Float32Array(PARTICLES * 4), e = new Float32Array(PARTICLES * 2);
    for (let i = 0; i < PARTICLES; i++) {
      s[i * 4] = Math.random() * Math.PI * 2; s[i * 4 + 1] = Math.random() * 2 - 1; s[i * 4 + 2] = Math.sqrt(Math.random()); s[i * 4 + 3] = 0.5 + Math.random();
      e[i * 2] = Math.random(); e[i * 2 + 1] = Math.random();
    }
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PARTICLES * 3), 3));
    geo.setAttribute("aS", new THREE.BufferAttribute(s, 4));
    geo.setAttribute("aE", new THREE.BufferAttribute(e, 2));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uT: { value: 0 }, uH: { value: 0 }, uF: { value: 0 }, uLen: { value: 0.38 }, uR: { value: 0.19 }, uPx: { value: 30 },
        uC: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() },
      },
      vertexShader: PVERT, fragmentShader: PFRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    return { geo, mat };
  }, []);
  useEffect(() => () => { pellet.dispose(); shellMat.dispose(); swarm.geo.dispose(); swarm.mat.dispose(); }, [pellet, shellMat, swarm]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix3(), c: new THREE.Vector3(), a: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3(), n: new THREE.Vector3(), cam: new THREE.Vector3() }), []);
  const cool = useMemo(() => new THREE.Color(0.35, 0.65, 2.0), []);
  const white = useMemo(() => new THREE.Color(1.1, 1.05, 1.0), []);
  const fire = useMemo(() => new THREE.Color(2.2, 0.9, 0.25), []);

  useFrame(({ clock, camera }, dt) => {
    const red = prefersReduced(), t = red ? 0 : clock.elapsedTime, S = st.current;
    // heat: the cursor's closeness to the core; with no hover (touch), a slow idle breath
    const near = PTR.over ? Math.max(0, 1 - Math.hypot(PTR.sx * 1.2, PTR.sy) / 1.15) : 0.12 + 0.1 * Math.sin(t * 0.6);
    S.heat += (near - S.heat) * Math.min(1, dt * (near > S.heat ? 1.6 : 0.6));
    if (IGNITE.n !== S.n) { S.n = IGNITE.n; S.flareAt = clock.elapsedTime; }
    const fa = clock.elapsedTime - S.flareAt;
    S.flare = fa >= 0 && fa < 3 ? Math.exp(-fa * 1.5) * Math.min(1, fa * 12) : 0;
    const h = Math.min(1, S.heat + S.flare * 0.6); HEAT.v = h;

    if (spin.current) spin.current.rotation.z += dt * (red ? 0 : 0.1 + h * 0.6);
    const o = orient.current; if (!o) return;
    o.updateMatrixWorld();
    // core frame in world space: centre, axis, and two perpendiculars for the swarm
    tmp.c.set(0, 0, 0).applyMatrix4(o.matrixWorld);
    tmp.m.setFromMatrix4(o.matrixWorld);
    const sc = o.scale.x;
    tmp.a.set(0, 0, 1).applyMatrix3(tmp.m).normalize();
    tmp.u.set(1, 0, 0).applyMatrix3(tmp.m).normalize();
    tmp.v.crossVectors(tmp.a, tmp.u).normalize();
    const u = swarm.mat.uniforms;
    u.uT.value = t; u.uH.value = h; u.uF.value = S.flare; u.uC.value.copy(tmp.c); u.uA.value.copy(tmp.a); u.uU.value.copy(tmp.u); u.uV.value.copy(tmp.v);
    u.uLen.value = 0.38 * sc; u.uR.value = 0.19 * sc; u.uPx.value = 15 * size.height / 600 * Math.min(2, gl.getPixelRatio());

    // cut planes through the centre: remove the wedge that faces the camera and the sky
    tmp.cam.copy(camera.position).sub(tmp.c); tmp.cam.y = 0; tmp.cam.normalize();
    planes[0].setFromNormalAndCoplanarPoint(tmp.n.copy(tmp.cam).negate(), tmp.c);
    planes[1].setFromNormalAndCoplanarPoint(tmp.n.set(0, -1, 0), tmp.c);

    // pellets: blue when cool, white-hot, then a flare tints them toward fire
    pellet.color.copy(cool).lerp(white, Math.min(1, h * 1.2)).lerp(fire, Math.min(1, S.flare * 1.6));
    const core = part.mats.core as THREE.MeshBasicMaterial;
    core.color.copy(pellet.color).multiplyScalar(0.6);
    const dark = part.mats.dark as THREE.MeshStandardMaterial;
    dark.color.setHex(0x1c2025); dark.roughness = 0.45; dark.metalness = 0.6; dark.envMapIntensity = 0.6;
    dark.emissive.setRGB(0.05, 0.16, 0.55); dark.emissiveIntensity = 0.02 + h * 0.08;
    if (light.current) {
      light.current.position.copy(tmp.c);
      light.current.color.setRGB(0.45 + h * 0.4 + S.flare * 0.5, 0.65 + h * 0.15, 1.0 - h * 0.3 - S.flare * 0.4);
      light.current.intensity = 1.5 + h * 7 + S.flare * 25 + (red ? 0 : Math.sin(t * 11) * h * 2);
    }
    if (shell.current) {
      shell.current.position.copy(tmp.c);
      const s = 0.25 + Math.pow(Math.min(fa, 1.2), 0.6) * 1.9; shell.current.scale.setScalar(s); shell.current.visible = fa >= 0 && fa < 1.2;
      shellMat.uniforms.uO.value = 2.4 * (1 - Math.min(1, fa / 1.2)) * Math.min(1, fa * 12);
    }
  });

  return (
    <>
      <group ref={orient} rotation={[0.42, -1.0, 0]} scale={1.3}>
        {/* the RTG's axis is z in the model; spin it about that axis */}
        <group ref={spin}>
          <group position={[0, 0.3, -2.05]}><PartMeshes part={part} /></group>
          {/* stacked fuel pellets along the axis */}
          {[-0.3, -0.18, -0.06, 0.06, 0.18, 0.3].map((z) => (
            <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} material={pellet}><cylinderGeometry args={[0.095, 0.095, 0.075, 28]} /></mesh>
          ))}
        </group>
      </group>
      <points geometry={swarm.geo} material={swarm.mat} frustumCulled={false} />
      <mesh ref={shell} material={shellMat} visible={false}><sphereGeometry args={[1, 48, 32]} /></mesh>
      <pointLight ref={light} distance={5} decay={1.5} intensity={3} />
    </>
  );
}

export default function RtgScene() {
  return (
    <Stage label="The probe's RTG power core, cut away to show glowing fuel pellets and a swarm of particles inside. It heats as the cursor gets close and particles escape as sparks; clicking fires a flare." camera={[0, 1.0, 3.8]} fov={36} bloom={1.1} parallax={0.25}
      fit={(a) => (a < 1.1 ? Math.max(3.6, 1.3 / (Math.tan((18 * Math.PI) / 180) * a)) : 3.6)}>
      <Rtg />
    </Stage>
  );
}
