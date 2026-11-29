"use client";

import Director from "./Director";
import Effects from "./Effects";
import Planet from "./Planet";
import ProbeModel from "./ProbeModel";
import ProbeParticles from "./ProbeParticles";
import Stars from "./Stars";
import Studio from "./Studio";

/** Mount order matters: the Director's frame callback runs first and sets up the frame state. */
export default function Scene() {
  return (
    <>
      <Director />
      <Studio />
      <Stars />
      <Planet />
      <ProbeModel />
      <ProbeParticles />
      <Effects />
    </>
  );
}
