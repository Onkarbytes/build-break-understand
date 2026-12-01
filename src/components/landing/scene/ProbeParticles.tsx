"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { particleCount, tier } from "@/lib/perf";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { PLANET_PARKED, PLANET_RADIUS } from "@/lib/planet";
import { ANCHOR, buildProbe, EXPLODE, MODULES } from "@/lib/probe";
import { R } from "@/lib/random";
import { SIGNAL_GLSL } from "@/lib/brand";
import { S } from "../state";

const vertexShader = /* glsl */ `
  uniform float uBuild, uUnd, uHover, uShardN, uSize, uPix, uMouseOn;
  uniform sampler2D uShards; uniform vec3 uPartOff[6]; uniform vec3 uMouse;
  attribute vec3 aStart, aColor, aCenter, aAxis; attribute float aPart, aRand, aSid;
  varying vec3 vColor; varying float vAlpha;
  vec3 rot(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
  void main() {
    // staggered launch: modules in order, particles jittered within a module
    float d = aPart / 6.0 * 0.55 + aRand * 0.22;
    float l = clamp((uBuild - d) / 0.23, 0.0, 1.0);
    float e = l * l * (3.0 - 2.0 * l);
    // rigid shard transform from the physics texture: xyz offset, w rotation angle
    vec4 sh = texture2D(uShards, vec2((aSid + 0.5) / uShardN, 0.5));
    vec3 local = aCenter + rot(position - aCenter, aAxis, sh.w) + sh.xyz;
    vec3 off = vec3(0.0); int pi = int(aPart + 0.5);
    for (int i = 0; i < 6; i++) { if (i == pi) off = uPartOff[i]; }
    if (pi == 3) off.x *= sign(position.x);
    vec3 p = mix(aStart, local + off, e) + vec3(sin(aRand * 50.0), 1.0, cos(aRand * 50.0)) * sin(l * 3.14159) * (2.0 + aRand * 4.0);
    vec3 dm = p - uMouse; float dist = length(dm);
    p += dm / (dist + 0.0001) * uMouseOn * 0.32 * exp(-dist * dist * 2.5);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float since = uBuild - d - 0.23;
    float fl = since > 0.0 ? exp(-since * 22.0) : 0.0;
    float hov = (1.0 - step(0.5, abs(aPart - uHover))) * uUnd;
    vec3 lime = ${SIGNAL_GLSL};
    vec3 col = mix(aColor, lime, fl * 0.95);
    col = mix(col, lime, hov * 0.9);
    col = mix(col, vec3(0.47, 0.49, 0.5), clamp(length(sh.xyz) * 0.12, 0.0, 0.45));
    vColor = col;
    vAlpha = (0.55 + hov * 0.3) * smoothstep(0.0, 0.04, l);
    gl_PointSize = min(uSize * uPix * (1.0 + hov * 0.5) / -mv.z, 5.0 * uPix);
  }`;
const fragmentShader = /* glsl */ `
  varying vec3 vColor; varying float vAlpha;
  void main() {
    vec2 q = gl_PointCoord - 0.5; float r = dot(q, q); if (r > 0.25) discard;
    gl_FragColor = vec4(vColor * smoothstep(0.25, 0.0, r) * vAlpha, 1.0);
  }`;

/** The probe as particles: launch from the planet, rigid-shard physics for the Break act, labels for Understand. */
/** Which column each module's label sits in (-1 left, 1 right), remembered between frames. */
const labelSide: number[] = [];
/** Narrow screens: which of the two bottom columns each label sits in, kept between frames (hysteresis, like labelSide). */
let narrowSide: number[] = [];
/** Narrow screens: top-to-bottom order inside each column, kept between frames. */
const narrowOrder: Record<number, number[]> = { [-1]: [], [1]: [] };
/** Narrow screens: x where each column's leader lines end (just past its widest label), set per frame. */
const gutter: Record<number, number> = { [-1]: 0, [1]: 0 };
/** Narrow screens: the top of the phone pill nav, measured on resize, so the labels stop above it. */
const navTop = { w: 0, h: 0, y: 0 };
/**
 * Label widths, measured in one pass when the viewport changes (or fonts finish loading), not every frame:
 * reading offsetWidth between the per-label style writes forced a layout per label, every frame.
 */
const widths = { key: "", fonts: false, w: [] as number[] };
function labelWidths(W: number, H: number) {
  const fontsReady = typeof document !== "undefined" && document.fonts?.status === "loaded";
  const key = `${W}x${H}`;
  if (key !== widths.key || fontsReady !== widths.fonts || widths.w.some((v, i) => !v && S.labels[i]?.el)) {
    widths.key = key; widths.fonts = fontsReady;
    widths.w = S.labels.map((l) => l?.el?.offsetWidth ?? 0);
  }
  return widths.w;
}

export default function ProbeParticles() {
  const { camera, gl, size } = useThree();
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const count = particleCount(tier(), small);

  const sim = useMemo(() => {
    const cloud = buildProbe(count);
    const NS = cloud.shards.length;
    // launch sites on the planet's day side, under the parked probe
    const start = new Float32Array(count * 3), toProbe = PLANET_PARKED.clone().negate().normalize(), v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      do { v.set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.01 || v.clone().normalize().dot(toProbe) < 0.55);
      v.normalize().multiplyScalar(PLANET_RADIUS * 1.02).add(PLANET_PARKED);
      start.set([v.x, v.y, v.z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(cloud.target, 3));
    geo.setAttribute("aStart", new THREE.BufferAttribute(start, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(cloud.color, 3));
    geo.setAttribute("aCenter", new THREE.BufferAttribute(cloud.center, 3));
    geo.setAttribute("aAxis", new THREE.BufferAttribute(cloud.axis, 3));
    geo.setAttribute("aPart", new THREE.BufferAttribute(cloud.part, 1));
    geo.setAttribute("aRand", new THREE.BufferAttribute(cloud.rand, 1));
    geo.setAttribute("aSid", new THREE.BufferAttribute(cloud.shardId, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
    const data = new Float32Array(NS * 4);
    const tex = new THREE.DataTexture(data, NS, 1, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    const partOff = MODULES.map(() => new THREE.Vector3());
    const mat = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uBuild: { value: 0 }, uUnd: { value: 0 }, uHover: { value: -1 }, uShards: { value: tex }, uShardN: { value: NS },
        uPartOff: { value: partOff }, uMouse: { value: new THREE.Vector3(99, 99, 99) }, uMouseOn: { value: 0 },
        uSize: { value: (small ? 24 : 19) * (tier() === "lite" ? 1.25 : 1) /* fewer, slightly larger points in lite */ }, uPix: { value: 1 },
      },
    });
    return {
      cloud, NS, geo, mat, tex, data, partOff,
      off: new Float32Array(NS * 3), vel: new Float32Array(NS * 3), ang: new Float32Array(NS), angV: new Float32Array(NS),
      exploded: false, prevMouse: null as THREE.Vector3 | null,
      ray: new THREE.Raycaster(), plane: new THREE.Plane(), dir: new THREE.Vector3(), proj: new THREE.Vector3(), mw: new THREE.Vector3(),
    };
  }, [count, small]);

  useEffect(() => {
    // next frame: on a client-side return to "/" the canvas can mount before the HUD spans register
    const r = requestAnimationFrame(() => {
      if (S.dom.n) S.dom.n.textContent = count.toLocaleString("en-US");
      if (S.dom.s) S.dom.s.textContent = sim.NS.toLocaleString("en-US");
    });
    return () => { cancelAnimationFrame(r); sim.geo.dispose(); sim.mat.dispose(); sim.tex.dispose(); };
  }, [count, sim]);

  const blast = (cx: number, cy: number, cz: number, radius: number, power: number) => {
    const { shards } = sim.cloud, { off, vel, angV } = sim;
    for (let i = 0; i < sim.NS; i++) {
      const C = shards[i].c;
      const px = C[0] + off[i * 3] - cx, py = C[1] + off[i * 3 + 1] - cy, pz = C[2] + off[i * 3 + 2] - cz;
      const d = Math.hypot(px, py, pz) + 0.0001;
      if (d > radius) continue;
      const f = power * (1 - d / radius) * (0.6 + R() * 0.8);
      vel[i * 3] += (px / d) * f; vel[i * 3 + 1] += (py / d) * f + R() * f * 0.3; vel[i * 3 + 2] += (pz / d) * f;
      angV[i] += (R() - 0.5) * f * 1.6;
    }
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    const { off, vel, ang, angV, data, cloud, mat } = sim;
    const p = S.prog, free = S.phase === 2;
    mat.uniforms.uPix.value = gl.getPixelRatio();

    // pointer in world space, on a plane through the origin facing the camera
    let mw: THREE.Vector3 | null = null;
    if (S.mouse.inside) {
      sim.ray.setFromCamera(new THREE.Vector2(S.mouse.nx, S.mouse.ny), camera);
      camera.getWorldDirection(sim.dir);
      sim.plane.setFromNormalAndCoplanarPoint(sim.dir, new THREE.Vector3(0, 0, 0));
      mw = sim.ray.ray.intersectPlane(sim.plane, sim.mw);
    }
    let mvx = 0, mvy = 0, mvz = 0, mspd = 0;
    if (mw && sim.prevMouse && dt > 0) { mvx = (mw.x - sim.prevMouse.x) / dt; mvy = (mw.y - sim.prevMouse.y) / dt; mvz = (mw.z - sim.prevMouse.z) / dt; mspd = Math.hypot(mvx, mvy, mvz); }
    sim.prevMouse = mw ? mw.clone() : null;

    // debris strike on the starboard wing when the Break act begins.
    // Reduced motion: no chromatic jolt, and the probe cracks open gently (low power, heavy drag) instead of flying apart.
    const calm = S.reduced;
    // calm: place the shards where the blast would send them a short way off, with no flight
    const settle = () => { for (let i = 0; i < sim.NS; i++) { for (let k = 0; k < 3; k++) { off[i * 3 + k] += vel[i * 3 + k] * 0.18; vel[i * 3 + k] = 0; } ang[i] += angV[i] * 0.18; angV[i] = 0; } };
    if (p > 0.42 && !sim.exploded) { sim.exploded = true; blast(2.6, 0.4, 1.4, 9, 5.5); blast(0, 0, 0, 4, 1.5); if (calm) settle(); else if (p < 0.6) S.impact = 1; }
    if (p < 0.36) sim.exploded = false;
    if (S.strike) { S.strike = false; if (mw && free) { blast(mw.x, mw.y, mw.z, 2.2, 6); if (calm) settle(); else S.impact = Math.max(S.impact, 0.6); } }
    if (calm && !free) { off.fill(0); vel.fill(0); ang.fill(0); angV.fill(0); } // reassemble instantly instead of springing home

    // rigid shards: free flight with drag in Break, critically damped springs home otherwise
    const drag = Math.pow(free ? 0.99 : 0.86, dt * 60), spring = free ? 0 : 38;
    let moving = 0, peak = 0;
    for (let i = 0; i < sim.NS; i++) {
      const o = i * 3, C = cloud.shards[i].c;
      if (free && mw && mspd > 0.4 && !calm) {
        const dx = C[0] + off[o] - mw.x, dy = C[1] + off[o + 1] - mw.y, dz = C[2] + off[o + 2] - mw.z, dd = dx * dx + dy * dy + dz * dz;
        if (dd < 0.9) { const f = (1 - dd / 0.9) * 0.09; vel[o] += mvx * f; vel[o + 1] += mvy * f; vel[o + 2] += mvz * f; angV[i] += (R() - 0.5) * mspd * f; }
      }
      if (spring) { vel[o] -= off[o] * spring * dt; vel[o + 1] -= off[o + 1] * spring * dt; vel[o + 2] -= off[o + 2] * spring * dt; angV[i] -= ang[i] * spring * dt; }
      else {
        const L = Math.hypot(C[0] + off[o], C[1] + off[o + 1], C[2] + off[o + 2]);
        if (L > 11) { const pull = ((L - 11) * 1.5 * dt) / L; vel[o] -= (C[0] + off[o]) * pull; vel[o + 1] -= (C[1] + off[o + 1]) * pull; vel[o + 2] -= (C[2] + off[o + 2]) * pull; }
      }
      vel[o] *= drag; vel[o + 1] *= drag; vel[o + 2] *= drag; angV[i] *= free ? drag : 0.8;
      off[o] += vel[o] * dt; off[o + 1] += vel[o + 1] * dt; off[o + 2] += vel[o + 2] * dt; ang[i] += angV[i] * dt;
      const sp = Math.hypot(vel[o], vel[o + 1], vel[o + 2]);
      if (sp > 0.08) moving++;
      if (sp > peak) peak = sp;
      data[i * 4] = off[o]; data[i * 4 + 1] = off[o + 1]; data[i * 4 + 2] = off[o + 2]; data[i * 4 + 3] = ang[i];
    }
    sim.tex.needsUpdate = true;

    const und = S.und;
    sim.partOff.forEach((v, i) => v.set(EXPLODE[i][0] * und, EXPLODE[i][1] * und, EXPLODE[i][2] * und));
    const u = mat.uniforms;
    u.uBuild.value = S.build; u.uUnd.value = und; u.uHover.value = S.hover;
    const mk = 1 - Math.exp(-6.3 * dt); // ~0.1 per frame at 60 fps, the same at any frame rate
    if (mw && !free && !calm) { u.uMouse.value.copy(mw); u.uMouseOn.value += (1 - u.uMouseOn.value) * mk; } else u.uMouseOn.value *= 1 - mk;
    if (S.dom.mov) S.dom.mov.textContent = String(moving);
    if (S.dom.v) S.dom.v.textContent = peak.toFixed(1);

    // labels: project anchors, stack per side, draw leader lines
    const labelsEl = S.dom.labels, show = und > 0.6;
    if (labelsEl) { labelsEl.style.opacity = String(Math.max(0, (und - 0.6) / 0.4)); labelsEl.style.pointerEvents = show ? "" : "none"; }
    if (und <= 0.01) return;
    const W = size.width, H = size.height, narrow = W < 640;
    const lw = labelWidths(W, H);
    const colL = narrow ? 16 : Math.max(40, W * 0.5 - 680), colR = narrow ? W - 16 : Math.min(W - 40, W * 0.5 + 680);
    const placed = ANCHOR.map((A, i) => {
      const E = EXPLODE[i];
      sim.proj.set(A[0] + E[0] * und, A[1] + E[1] * und, A[2] + E[2] * und);
      (S.anchors[i] ??= new THREE.Vector3()).copy(sim.proj);
      sim.proj.project(camera);
      const ax = (sim.proj.x * 0.5 + 0.5) * W, ay = (-sim.proj.y * 0.5 + 0.5) * H;
      // side with hysteresis: an anchor near the middle (the nozzle sits right under the bus) keeps its side
      // until it is clearly across, so camera sway can't flip its label left/right every frame
      const prev = labelSide[i], off = ax - W * 0.5, band = W * 0.07;
      const side = narrow ? -1 : prev && Math.abs(off) < band ? prev : off < 0 ? -1 : 1;
      labelSide[i] = side;
      return { i, ax, ay, side, ly: ay };
    });
    if (narrow) {
      // Two columns of three under the probe, above the pill nav. One column of six was taller than the space
      // between the probe and the nav, so its top labels sat on the probe and the last one hid behind the nav.
      if (navTop.w !== W || navTop.h !== H) {
        const nav = document.querySelector(".pillnav")?.getBoundingClientRect();
        navTop.w = W; navTop.h = H; navTop.y = nav && nav.top > H * 0.5 ? nav.top : H - 24;
      }
      // the three leftmost anchors take the left column; a pair only swaps once clearly across, so sway can't flip it
      if (narrowSide.length !== placed.length) {
        narrowSide = [];
        [...placed].sort((a, b) => a.ax - b.ax).forEach((q, n) => { narrowSide[q.i] = n < placed.length / 2 ? -1 : 1; });
      }
      const lft = placed.filter((q) => narrowSide[q.i] < 0), rgt = placed.filter((q) => narrowSide[q.i] > 0);
      const a = lft.reduce((m, q) => (q.ax > m.ax ? q : m), lft[0]), b = rgt.reduce((m, q) => (q.ax < m.ax ? q : m), rgt[0]);
      if (a && b && a.ax - b.ax > W * 0.06) { narrowSide[a.i] = 1; narrowSide[b.i] = -1; }
      const rows = Math.ceil(placed.length / 2), pitch = 46, bottom = navTop.y - 16 - 23;
      [-1, 1].forEach((sd) => {
        const col = placed.filter((q) => narrowSide[q.i] === sd);
        // every leader line in a column ends on one shared x past its widest label, so no line runs through a label
        const tw = Math.max(0, ...col.map((q) => lw[q.i] ?? 0));
        const gx = (gutter[sd] = sd < 0 ? colL + tw + 10 : colR - tw - 10), gy = bottom - (rows - 1) * pitch * 0.5;
        // order the rows by each anchor's angle seen from the gutter (steepest on top), so the lines never cross;
        // neighbours only swap once clearly out of order, so camera sway can't shuffle the column every frame
        const ang: Record<number, number> = {};
        col.forEach((q) => { ang[q.i] = sd * Math.atan2(q.ax - gx, gy - q.ay); });
        let ord = narrowOrder[sd].filter((i) => i in ang);
        if (ord.length !== col.length) ord = col.map((q) => q.i).sort((a, b) => ang[a] - ang[b]);
        for (let pass = 0; pass < ord.length; pass++)
          for (let n = 0; n < ord.length - 1; n++)
            if (ang[ord[n]] - ang[ord[n + 1]] > 0.04) [ord[n], ord[n + 1]] = [ord[n + 1], ord[n]];
        narrowOrder[sd] = ord;
        ord.forEach((i, n) => { const q = placed[i]; q.side = sd; q.ly = bottom - (rows - 1 - n) * pitch; });
      });
    } else [-1, 1].forEach((sd) => {
      const col = placed.filter((q) => q.side === sd).sort((a, b) => a.ay - b.ay);
      // 76 px between rows (was 66: "Journal" and "Module 02 · Propulsion" nearly touched on the right)
      const ROW = 76;
      // right column starts under the HUD readout (top right, down to ~155 px), which "Contact" ran into on short screens
      let minY = sd > 0 ? 192 : 120; // (a label is centred on ly and ~50 px tall)
      col.forEach((q) => { q.ly = Math.max(q.ly, minY); minY = q.ly + ROW; });
      // the planet fills the lower right in this view: the right column stops above it, in dark space, where
      // labels laid over the lit terrain and clouds were hard to read
      let maxY = sd > 0 ? Math.min(H - 110, H * 0.68) : H - 110;
      for (let c = col.length - 1; c >= 0; c--) { col[c].ly = Math.min(col[c].ly, maxY); maxY = col[c].ly - ROW; }
    });
    placed.forEach((q) => {
      const L = S.labels[q.i]; if (!L?.el) return;
      const tw = lw[q.i] ?? 0, left = q.side < 0, hot = S.hover === q.i;
      L.el.tabIndex = show ? 0 : -1;
      L.el.classList.toggle("right", narrow ? !left : left);
      L.el.classList.toggle("hot", hot);
      L.el.style.left = `${left ? colL : colR - tw}px`;
      L.el.style.top = `${q.ly}px`;
      if (L.line) {
        L.line.setAttribute("x1", String(q.ax)); L.line.setAttribute("y1", String(q.ay));
        L.line.setAttribute("x2", String(narrow ? gutter[q.side] : left ? colL + tw + 10 : colR - tw - 10)); L.line.setAttribute("y2", String(q.ly));
        L.line.setAttribute("class", hot ? "hot" : "");
      }
      if (L.dot) { L.dot.setAttribute("cx", String(q.ax)); L.dot.setAttribute("cy", String(q.ay)); L.dot.setAttribute("class", hot ? "hot" : ""); }
    });
  });

  return <points geometry={sim.geo} material={sim.mat} frustumCulled={false} />;
}
