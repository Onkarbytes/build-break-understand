"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import { S } from "../state";
import Director from "./Director";
import Effects from "./Effects";
import IntroSun from "./IntroSun";
import Planet from "./Planet";
import ProbeModel from "./ProbeModel";
import ProbeParticles from "./ProbeParticles";
import Stars from "./Stars";
import Studio from "./Studio";
import Traffic from "./Traffic";

/**
 * Warms the GPU under the preloader: one render of the whole scene (planet and probe both in view) into a
 * tiny offscreen target. three otherwise compiles programs and uploads buffers the first time an object
 * comes into view, and the opening shot's sweep brings the probe and its particle field into view
 * mid-shot: a half-second hitch on an integrated GPU (Iris Xe).
 */
function Warmup() {
  const { gl, scene } = useThree();
  useEffect(() => {
    if (!S.sceneAt) S.sceneAt = performance.now();
    let frames = 0, id = 0;
    const run = () => {
      if (++frames < 3) { id = requestAnimationFrame(run); return; } // let the frame loop place everything first
      const cam = new THREE.PerspectiveCamera(110, 1, 1, 4000);
      cam.position.set(0, 140, 320); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
      const rt = new THREE.WebGLRenderTarget(64, 64), prev = gl.getRenderTarget();
      gl.setRenderTarget(rt); gl.render(scene, cam); gl.setRenderTarget(prev);
      rt.dispose();
      S.warm = true;
    };
    id = requestAnimationFrame(run);
    return () => cancelAnimationFrame(id);
  }, [gl, scene]);
  return null;
}

/** Mount order matters: the Director's frame callback runs first and sets up the frame state. */
/** fx=false drops the post-processing pass (lite tier, or when the frame rate stays low). */
export default function Scene({ fx = true }: { fx?: boolean }) {
  return (
    <>
      <Director />
      <Studio />
      <Stars />
      <IntroSun />
      <Planet />
      <Traffic />
      <ProbeModel />
      <ProbeParticles />
      {fx && <Effects />}
      <Warmup />
    </>
  );
}
