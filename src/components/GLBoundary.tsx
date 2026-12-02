"use client";

import { Component } from "react";

/** Whether this browser can make a WebGL context at all (checked once; the test context is released straight away). */
let glOk: boolean | null = null;
export function hasWebGL() {
  if (typeof window === "undefined") return true;
  if (glOk !== null) return glOk;
  try {
    const c = document.createElement("canvas"), g = c.getContext("webgl2") ?? c.getContext("webgl");
    g?.getExtension("WEBGL_lose_context")?.loseContext();
    glOk = !!g;
  } catch { glOk = false; }
  return glOk;
}

/**
 * Catches a failed WebGL start (turned off, blocked by policy, a lost driver) so the rest of the page keeps working.
 * R3F's own `fallback` prop doesn't cover a context that throws on creation; without this the whole route errored.
 */
export default class GLBoundary extends Component<{ children: React.ReactNode; fallback: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { /* the fallback says what happened; nothing to report */ }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
