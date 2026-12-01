"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, SMAA, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import GLBoundary, { hasWebGL } from "@/components/GLBoundary";
import * as THREE from "three";
import { tier } from "@/lib/perf";
import { isReading } from "@/lib/reading";

/**
 * Shared 3D stage for the module pages: the same studio lighting, tone mapping and bloom as the
 * landing, so a module up close looks like the part you clicked in orbit. Renders only while on screen.
 */

/** Page-wide pointer, normalised to the viewport (-1..1, y up) and to the stage (sx, sy), plus whether it's over the stage. */
export const PTR = { x: 0, y: 0, sx: 0, sy: 0, over: false, down: false };

export const prefersReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Points opted-in materials at the stage environment so their own envMapIntensity applies (same trick as the landing). */
export function useEnvOn(mats: THREE.Material[]) {
  useFrame(({ scene }) => {
    const env = scene.environment;
    if (!env) return;
    for (const m of mats) if (m instanceof THREE.MeshStandardMaterial && m.envMap !== env) { m.envMap = env; m.needsUpdate = true; }
  });
}

/** Studio light: warm key softbox, cool rims, blue bounce from below. Rendered once, nothing downloaded. */
function LabStudio({ glint }: { glint?: boolean }) {
  const sweep = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { if (sweep.current && glint) sweep.current.position.x = Math.sin(clock.elapsedTime * 0.35) * 9; });
  return (
    <Environment resolution={256} frames={glint ? Infinity : 1} environmentIntensity={0}>
      <color attach="background" args={["#0b0f17"]} />
      <Lightformer form="rect" color="#fff4e6" intensity={1.8} position={[-5, 4, 8]} scale={[10, 6, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#ffe2b0" intensity={1.5} position={[0, 0.5, 14]} scale={[16, 9, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#cfe0ff" intensity={0.5} position={[9, 1, 4]} scale={[5, 10, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#6f8fc4" intensity={0.55} position={[0, -9, 2]} scale={[20, 20, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#9cc2ff" intensity={0.6} position={[6, 3, -8]} scale={[4, 12, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" color="#ffffff" intensity={1.2} position={[0, 10, 0]} scale={[16, 3, 1]} target={[0, 0, 0]} />
      <group ref={sweep}><Lightformer form="rect" color="#ffffff" intensity={glint ? 0.5 : 0} position={[0, 2, 9]} scale={[0.6, 14, 1]} target={[0, 0, 0]} /></group>
    </Environment>
  );
}

/** Eases the camera a little toward the pointer, for parallax. */
function Parallax({ amount = 0.35, base, fit }: { amount?: number; base: [number, number, number]; fit?: (aspect: number) => number }) {
  const { camera, size } = useThree();
  const b = useMemo(() => new THREE.Vector3(...base), [base]);
  useFrame((_, dt) => {
    // exponential damping: the same glide at 30, 60 or 144 fps
    const k = 1 - Math.exp(-2.5 * Math.min(dt, 0.1)), z = fit ? fit(size.width / Math.max(1, size.height)) : b.z;
    const a = prefersReduced() ? 0 : amount; // reduced motion: no pointer sway on the camera
    camera.position.x += (b.x + PTR.x * a - camera.position.x) * k;
    camera.position.y += (b.y + PTR.y * a * 0.6 - camera.position.y) * k;
    camera.position.z += (z - camera.position.z) * (camera.position.z === b.z && z !== b.z ? 1 : k);
    camera.lookAt(0, 0, 0);
  });
  return null;
}

const NoGL = () => <p className="stage-nogl">3D view unavailable: this browser has WebGL turned off.</p>;

export default function Stage({
  children, camera = [0, 0, 6], fov = 32, className, label, glint, bloom = 0.8, threshold = 0.9, parallax = 0.35, onReady, fit,
}: {
  children: React.ReactNode; camera?: [number, number, number]; fov?: number; className?: string; label: string;
  glint?: boolean; bloom?: number; parallax?: number; onReady?: () => void;
  /** Bloom luminance threshold: raise it so only emissive parts glow. */
  threshold?: number;
  /** Camera distance for a given aspect ratio, so wide subjects still fit on a phone. */
  fit?: (aspect: number) => number;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  // lite tier (see lib/perf): 1x pixels, no MSAA, no bloom pass
  // (null until known on the client, so the GL context is created once with the right settings)
  const [lite, setLite] = useState<boolean | null>(null);
  const [gl, setGl] = useState(true);
  useEffect(() => {
    setLite(tier() === "lite");
    // reading mode draws the part instead (see Drawing.tsx): no GL context at all
    const sync = () => setGl(hasWebGL() && !isReading());
    sync();
    window.addEventListener("bbu:read", sync);
    return () => window.removeEventListener("bbu:read", sync);
  }, []);

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setLive(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    const move = (e: PointerEvent) => {
      PTR.x = (e.clientX / window.innerWidth) * 2 - 1; PTR.y = -(e.clientY / window.innerHeight) * 2 + 1;
      const r = el.getBoundingClientRect();
      PTR.sx = ((e.clientX - r.left) / r.width) * 2 - 1; PTR.sy = -((e.clientY - r.top) / r.height) * 2 + 1;
      PTR.over = Math.abs(PTR.sx) <= 1 && Math.abs(PTR.sy) <= 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { io.disconnect(); window.removeEventListener("pointermove", move); };
  }, []);

  return (
    <div ref={wrap} className={`stage3d${ready ? " ready" : ""}${className ? ` ${className}` : ""}`} role="img" aria-label={label}>
      {!gl && !isReading() && <NoGL />}
      {lite !== null && gl && <GLBoundary fallback={<NoGL />}><Canvas
        dpr={lite ? 1 : [1, 2]}
        frameloop={live ? "always" : "never"}
        camera={{ position: camera, fov, near: 0.1, far: 200 }}
        // no canvas MSAA: on the full tier the composer renders into its own target, so it never applied (SMAA does the edges)
        gl={{ antialias: false, powerPreference: "high-performance" }}
        onCreated={({ gl }) => { gl.setClearColor(0x111315, 1); requestAnimationFrame(() => { setReady(true); onReady?.(); }); }}
        fallback={null}
      >
        <LabStudio glint={glint} />
        <ambientLight intensity={0.15} />
        <directionalLight position={[-4, 5, 6]} intensity={1.6} color="#fff1dc" />
        <directionalLight position={[5, -2, -6]} intensity={0.7} color="#7fb0ff" />
        {children}
        <Parallax amount={parallax} base={camera} fit={fit} />
        {!lite && (
          // the composer turns the renderer's tone mapping off; ToneMapping puts ACES back so full matches lite
          <EffectComposer multisampling={0}>
            <Bloom mipmapBlur luminanceThreshold={threshold} luminanceSmoothing={0.2} intensity={bloom} radius={0.75} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            <SMAA />
          </EffectComposer>
        )}
      </Canvas></GLBoundary>}
    </div>
  );
}
