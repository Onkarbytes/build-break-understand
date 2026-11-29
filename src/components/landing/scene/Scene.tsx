"use client";

import Director from "./Director";
import Effects from "./Effects";
import Planet from "./Planet";
import ProbeModel from "./ProbeModel";
import ProbeParticles from "./ProbeParticles";
import Stars from "./Stars";
import Studio from "./Studio";
import Traffic from "./Traffic";

/** Mount order matters: the Director's frame callback runs first and sets up the frame state. */
export default function Scene() {
  return (
    <>
      <Director />
      <Studio />
      <Stars />
      <Planet />
      <Traffic />
      <ProbeModel />
      <ProbeParticles />
      <Effects />
    </>
  );
}
