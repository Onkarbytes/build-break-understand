import * as THREE from "three";
import type { IntroAudio } from "@/lib/introAudio";

export interface LabelRefs { el: HTMLButtonElement | null; line: SVGLineElement | null; dot: SVGCircleElement | null; }

/**
 * Shared, mutable frame state. Written by input handlers and the Director,
 * read by scene components inside useFrame. Kept outside React so the
 * 60 fps loop never triggers a re-render.
 */
export const S = {
  progTarget: 0,
  prog: 0,
  phase: 0,
  build: 0,
  und: 0,
  zoom: 0,
  orbitT: 0.4,
  simT: 0,
  reduced: false,
  booted: false,
  /** Set once the scene has been rendered once offscreen (programs compiled, buffers uploaded); the preloader waits for it. */
  warm: false,
  /** performance.now() when the 3D scene mounted (0 = not yet). */
  sceneAt: 0,
  portrait: false,
  mouse: { nx: 0, ny: 0, inside: false },
  pointer: { x: -100, y: -100 },
  drag: { on: false, x: 0, y: 0, vy: 0.05, rx: 0.25 },
  spin: { y: 0, x: 0.25 },
  strike: false,
  /** 0..1 impact energy for the chromatic jolt; decays in Effects. */
  impact: 0,
  /** what the context cursor should say */
  cursorHint: "" as "" | "Drag" | "Strike" | "Open" | "Inspect",
  /** module index requested from the nav, opened once the exploded view is reached */
  pendingModule: -1,
  hover: -1,
  planetPos: new THREE.Vector3(),
  /** Unit vector toward the sun, in world space. Swings during the dive so the probe hangs over the sunset line. */
  sunDir: new THREE.Vector3(-270, 165, 225).normalize(),
  /** Smooth-scroll velocity (px per frame, signed), for velocity-driven motion like the ribbon. */
  scrollV: 0,
  /** True once the page has scrolled past the probe sequence into the content below. */
  past: false,
  /** World position of each module's anchor in the exploded view (written by ProbeParticles). */
  anchors: [] as THREE.Vector3[],
  /** Module the camera is pushing into on the way to its page (-1 = none), and how far along (0..1). */
  flyIdx: -1,
  fly: 0,
  /** Opening shot: progress 0..1 while it plays, its playback rate (sped up on skip), and a hook for when it ends. */
  introOn: false,
  intro: 1,
  introRate: 1 / 8.5,
  introEnd: null as null | (() => void),
  /** Ends the opening shot immediately (Skip intro, Enter the lab, or the page scrolled away). Set by Landing. */
  finishIntro: () => {},
  /** Word cues shown so far (0 none, 1 Build, 2 Break, 3 Understand), seconds since the cloud punch (-1 = not yet), and the optional sound bed. */
  introBeat: 0,
  introPunch: -1,
  audio: null as null | IntroAudio,
  /** Craft being inspected (-1 = none), the last one inspected (for the ease back), and how far the camera has moved in. */
  sel: -1,
  focusIdx: -1,
  focus: 0,
  hoverCraft: -1,
  /** Set by Landing: opens a craft's readout card, or reports an easter egg. */
  select: (i: number) => { S.sel = i; },
  egg: (_id: string) => {},
  /** 0..1 burst on the uplink line, for the ground-station easter egg. */
  uplinkBurst: 0,
  dom: {} as Record<string, HTMLElement | null>,
  labels: [] as LabelRefs[],
};

export type Phase = 0 | 1 | 2 | 3;
