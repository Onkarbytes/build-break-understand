"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { CUE_BUILD, CUE_UNDERSTAND, INTRO_R0, INTRO_T, introAltKm, introCurve, introFov, introPose, introSpin, PUNCH_R, SUN_INTRO } from "@/lib/intro";
import { orbitOffset, PLANET_RADIUS } from "@/lib/planet";
import { CRAFT, craftWorld } from "@/lib/traffic";
import { clamp01, smooth, TAU } from "@/lib/random";
import { S } from "../state";

interface Key { p: number; th: number; ph: number; r: number; ly: number }
/** Camera keyframes around the probe, by scroll progress. */
const KEYS: Key[] = [
  { p: 0.14, th: -0.2, ph: 0.18, r: 17, ly: 0.2 },
  { p: 0.34, th: 0.62, ph: 0.34, r: 12.5, ly: 0.1 },
  { p: 0.5, th: 1.1, ph: 0.2, r: 10.5, ly: 0.0 },
  { p: 0.66, th: 0.9, ph: 0.3, r: 13, ly: 0.2 },
  { p: 1.0, th: 0.68, ph: 0.36, r: 16, ly: 0.2 },
];
function camAt(p: number): Key {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i], b = KEYS[i + 1];
    if (p <= b.p) {
      const t = smooth(clamp01((p - a.p) / (b.p - a.p)));
      return { p, th: a.th + (b.th - a.th) * t, ph: a.ph + (b.ph - a.ph) * t, r: a.r + (b.r - a.r) * t, ly: a.ly + (b.ly - a.ly) * t };
    }
  }
  return KEYS[KEYS.length - 1];
}
/**
 * Sun direction for the establishing shot, and once parked. Parked, the sun sits low beyond the far
 * horizon: the probe is backlit, dawn lights the horizon band, and the near side is night with city lights.
 * (Picked by raycasting the parked camera's view of the planet; re-check with ?debug if the framing changes.)
 */
const SUN_PARKED = new THREE.Vector3(-0.3, 0.1, -0.95).normalize();
const win = (p: number, a: number, b: number, f = 0.03) => Math.max(0, Math.min(1, (p - a) / f, (b - p) / f));
const Y = new THREE.Vector3(0, 1, 0);
const POSE = { land: introPose(false), port: introPose(true) };
const HINTS = ["Drag the planet · scroll to dive in", "Keep scrolling", "Swipe to push · click to strike", "Pick a module"];

/** Owns scroll progress, the orbit, the camera move, lighting and the DOM copy/HUD. */
export default function Director() {
  const { camera, scene, gl } = useThree();
  // ?debug exposes the frame state, scene and renderer on window for inspection from devtools
  if (typeof window !== "undefined" && window.location.search.includes("debug")) Object.assign(window, { __bbu: { S, scene, camera, gl } });
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  const key = useRef<THREE.PointLight>(null);
  const look = useRef(new THREE.Vector3());
  const lk = useRef(new THREE.Vector3());
  const fps = useRef({ acc: 0, n: 0 });
  const v = useRef({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3() });

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    const cam = camera as THREE.PerspectiveCamera;
    const d = S.dom;
    const op = (el: HTMLElement | null | undefined, o: number) => { if (el) el.style.opacity = String(o); };
    S.simT += S.reduced ? 0 : dt;
    fps.current.acc += dt; fps.current.n++;
    if (fps.current.acc > 0.5) { if (d.fps) d.fps.textContent = String(Math.round(fps.current.n / fps.current.acc)); fps.current.acc = 0; fps.current.n = 0; }
    if (d.t) d.t.textContent = S.simT.toFixed(2);

    // progress and acts
    // exponential damping (1 - e^(-k dt)) everywhere below: the same glide at 30, 60 or 144 fps
    const damp = (k: number) => (S.reduced ? 1 : 1 - Math.exp(-k * dt));
    S.prog += (S.progTarget - S.prog) * damp(7);
    const p = S.prog;
    S.build = clamp01((p - 0.14) / 0.24);
    S.und = smooth(clamp01((p - 0.68) / 0.18));
    S.phase = p < 0.14 ? 0 : p < 0.38 ? 1 : p < 0.68 ? 2 : 3;
    const zr = clamp01((p - 0.012) / 0.13);
    S.zoom = zr < 0.5 ? 4 * zr * zr * zr : 1 - Math.pow(-2 * zr + 2, 3) / 2;

    const portrait = window.innerWidth < window.innerHeight;
    S.portrait = portrait;
    let fov = portrait ? 62 : 38;

    // orbit: the probe stays at the origin and the world moves around it
    if (zr === 0) S.orbitT += dt * 0.12 * (S.reduced ? 0 : 1);
    const parked = Math.PI / 2 + Math.ceil((S.orbitT - Math.PI / 2) / TAU) * TAU;
    const theta = S.orbitT + (parked - S.orbitT) * S.zoom;
    orbitOffset(theta, S.planetPos).negate();

    // planet spin with drag inertia
    // the opening shot holds the planet on the coastline it was framed for
    if (S.introOn) { S.spin.y = introSpin(portrait); S.drag.vy = 0.0015; }
    // (drag.vy is radians per 60 Hz frame: scaled by dt * 60 so a 30 fps machine spins at the same speed)
    else if (!S.drag.on) { S.drag.vy += (0.0015 - S.drag.vy) * (1 - Math.exp(-0.8 * dt)); S.spin.y += S.drag.vy * dt * 60 * (S.reduced ? 0 : 1); }
    S.spin.x += (S.drag.rx - S.spin.x) * (1 - Math.exp(-3 * dt));

    // camera: establishing shot on the planet, blended into the probe keyframes
    // reduced motion: no pointer parallax on the camera
    const k = camAt(p), m = S.reduced ? { nx: 0, ny: 0 } : S.mouse;
    const th = k.th + (S.reduced ? 0 : Math.sin(S.simT * 0.07) * 0.05) + m.nx * 0.06, ph = k.ph + m.ny * 0.03;
    const ply = k.ly - (portrait ? 2.2 * S.und : 0);
    const pc = new THREE.Vector3(Math.sin(th) * Math.cos(ph) * k.r, Math.sin(ph) * k.r + ply, Math.cos(th) * Math.cos(ph) * k.r);
    lk.current.set(portrait ? 0 : -74, portrait ? -44 : 24, 0).add(S.planetPos);
    const ic = new THREE.Vector3(m.nx * (portrait ? 6 : 10), (portrait ? 14 : 20) + m.ny * (portrait ? 4 : 6), portrait ? 300 : 235).add(lk.current);
    const z = S.zoom;
    cam.position.lerpVectors(ic, pc, z);
    look.current.set(lk.current.x * (1 - z), lk.current.y + (ply - lk.current.y) * z, lk.current.z * (1 - z));
    // leaving for a module page: push the camera into that part of the probe
    if (S.flyIdx >= 0 && S.anchors[S.flyIdx]) {
      S.fly = Math.min(1, S.fly + dt / (S.reduced ? 0.01 : 1.1));
      const f = S.fly * S.fly * (3 - 2 * S.fly), a = S.anchors[S.flyIdx];
      look.current.lerp(a, Math.min(1, f * 1.6));
      cam.position.lerp(a, f * 0.86);
    }
    const t = v.current;

    // inspecting a craft (establishing view only): ease in beside it with the planet curving away behind
    const want = S.sel >= 0 && S.prog < 0.02 && !S.introOn ? 1 : 0;
    S.focus += (want - S.focus) * damp(2.4);
    if (S.focus < 0.001) S.focus = 0;
    if (S.focus > 0 && S.focusIdx >= 0) {
      const f = smooth(S.focus), o = craftWorld(S.focusIdx, S.simT, S.planetPos, t.a);
      const n = t.b.copy(o).sub(S.planetPos).normalize(), side = t.c.crossVectors(n, Y).normalize();
      const k = CRAFT[S.focusIdx].model === "station" ? 1.7 : 1;
      t.d.copy(o).addScaledVector(n, 7 * k).addScaledVector(side, 9 * k).addScaledVector(Y, 2.5 * k);
      cam.position.lerp(t.d, f);
      look.current.lerp(t.a.addScaledVector(side, -2.2), f);
    }

    /*
     * Opening shot, in three beats that put the hero line together word by word:
     * Build: a low pass over the coast at dawn on a wide lens, sun high in frame, birds crossing.
     * Break: a hard climb that punches through the cloud deck (fog flash, chromatic kick, sub hit).
     * Understand: a long decelerating pull-back that swings around the planet, keeps it in frame, and
     * eases onto the establishing composition (planet right, copy left) the scroll scene starts from.
     */
    cam.up.copy(Y);
    if (S.introOn) {
      // wall-clock pace (not the capped sim step), so a slow device still gets an 8.5 s shot
      const step = Math.min(rawDt, 0.1);
      S.intro = Math.min(1, S.intro + step * S.introRate);
      const u = S.intro, pose = portrait ? POSE.port : POSE.land, c = introCurve(u);
      const off = t.a.copy(cam.position).sub(S.planetPos), rF = off.length();
      off.normalize();
      // drift along the coast toward the sunrise, then swing out to the establishing direction
      const dir = t.b.copy(pose.n0).addScaledVector(pose.t, 0.12 * Math.min(1, u / 0.34)).normalize().lerp(off, c.dir).normalize();
      const r = INTRO_R0 * Math.pow(rF / INTRO_R0, c.e);
      cam.position.copy(S.planetPos).addScaledVector(dir, r);
      // ground pass: look along the ground at the sunrise with the horizon in the lower third of the wide
      // lens; then look back at the planet, and finally ease onto the establishing target
      const tc = t.c.copy(SUN_INTRO).addScaledVector(dir, -SUN_INTRO.dot(dir)).normalize();
      const dip = Math.acos(Math.min(1, (PLANET_RADIUS * 1.03) / r)) * (portrait ? 0.42 : 0.5);
      t.d.copy(tc).multiplyScalar(Math.cos(dip)).addScaledVector(dir, -Math.sin(dip));
      const ground = t.e.copy(cam.position).addScaledVector(t.d, 80);
      look.current.copy(S.planetPos).lerp(lk.current, c.look).lerp(ground, c.horizon);
      cam.up.copy(dir).lerp(Y, c.up).normalize();
      fov += (introFov(portrait) - fov) * c.fov;

      // Break: the first frame above the cloud deck
      if (S.introPunch < 0 && r > PUNCH_R) { S.introPunch = 0; S.impact = Math.max(S.impact, 0.9); }
      else if (S.introPunch >= 0) S.introPunch += step;
      const beat = u >= CUE_UNDERSTAND ? 3 : S.introPunch >= 0 ? 2 : u >= CUE_BUILD ? 1 : 0;
      if (beat > S.introBeat) {
        S.introBeat = beat;
        if (d.c0) d.c0.dataset.beat = String(beat);
        S.audio?.hit(beat - 1);
      }
      // fog flash: a fast white-out as the camera breaks through, then a slower clear
      const fp = S.introPunch;
      op(d.fog, fp < 0 ? 0 : 0.82 * (fp < 0.07 ? fp / 0.07 : Math.exp(-(fp - 0.07) * 4.5)));
      S.audio?.update(clamp01((u - 0.2) / 0.25) * (1 - smooth(clamp01((u - 0.5) / 0.4))), u);

      // telemetry: mission clock (shot time, so a skip runs it fast) and altitude, scene scaled to Earth
      const clock = u * INTRO_T, alt = Math.round(introAltKm(r));
      if (d.tclock) d.tclock.textContent = `T+00:${String(Math.floor(clock)).padStart(2, "0")}.${String(Math.floor((clock % 1) * 100)).padStart(2, "0")}`;
      if (d.talt) d.talt.textContent = alt.toLocaleString("en-US");

      const lb = Math.min(1, u / 0.03, (1 - u) / 0.1);
      if (d.intro) d.intro.style.setProperty("--lb", lb.toFixed(3));
      for (let i = 0; i < 3; i++) op(d[`ic${i}`], [win(u, 0.04, 0.3, 0.04), win(u, 0.34, 0.62, 0.04), win(u, 0.66, 0.9, 0.04)][i]);
      if (u >= 1) { S.introOn = false; S.introEnd?.(); }
    }
    if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.lookAt(look.current);
    cam.updateMatrixWorld();

    // the sun swings low during the dive: the probe ends up over the sunset line, half the planet in night
    S.sunDir.copy(SUN_INTRO).lerp(SUN_PARKED, z).normalize();
    if (sun.current) { sun.current.position.copy(S.sunDir).multiplyScalar(300); sun.current.intensity = (1.6 + 0.25 * z) * Math.PI; }
    if (hemi.current) hemi.current.intensity = (0.55 - 0.5 * z) * Math.PI;
    if (amb.current) amb.current.intensity = (0.22 - 0.18 * z) * Math.PI;
    // a close key light on the probe only (its falloff is gone long before it reaches the planet)
    if (key.current) key.current.intensity = 650 * z;

    // copy + HUD
    // during the opening shot the hero stays up and its words are revealed one cue at a time (data-beat)
    const vis = [Math.max(0, 1 - p / 0.035) * (1 - S.focus), win(p, 0.16, 0.36), win(p, 0.42, 0.66), win(p, 0.7, 0.8)];
    vis.forEach((v, i) => {
      const el = d[`c${i}`]; op(el, v);
      // split-text reveal: lines rise in when the act starts, and reset once it is gone
      if (el && (i > 0 || (S.booted && !S.introOn))) { if (v > 0.15) el.classList.add("in"); else if (v === 0) el.classList.remove("in"); }
    });
    S.cursorHint = S.hoverCraft >= 0 && S.phase === 0 ? "Inspect" : S.phase === 0 && p < 0.05 ? "Drag" : S.phase === 2 ? "Strike" : "";
    if (d.asm) d.asm.textContent = String(Math.round(S.build * 100));
    const acts = [S.build, clamp01((p - 0.38) / 0.3), clamp01((p - 0.68) / 0.32)];
    for (let i = 0; i < 3; i++) {
      const bar = d[`bar${i}`]; if (bar) bar.style.transform = `scaleX(${acts[i].toFixed(3)})`;
      d[`act${i}`]?.classList.toggle("on", S.phase === i + 1);
    }
    if (d.hint) d.hint.textContent = S.phase === 0 && p >= 0.03 ? "Entering orbit" : HINTS[S.phase];
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={[0xcfe8ff, 0x20183a, 0.75 * Math.PI]} />
      <directionalLight ref={sun} position={[-270, 165, 225]} color={0xfff0d8} intensity={1.55 * Math.PI} />
      <pointLight ref={key} position={[-7, 6, 9]} color={0xfff0dc} intensity={0} decay={2} distance={26} />
      <ambientLight ref={amb} color={0x7083a8} intensity={0.28 * Math.PI} />
    </>
  );
}
