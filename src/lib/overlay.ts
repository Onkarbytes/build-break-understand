/**
 * Site-wide overlays (console, break mode, mission patch) are mounted once in the root layout and opened with
 * window events, so any button on any page can open them without a shared React context.
 */
export type OverlayCmd = "console" | "break" | "patch";
export const openOverlay = (what: OverlayCmd, detail?: { x: number; y: number }) =>
  window.dispatchEvent(new CustomEvent(`bbu:${what}`, { detail }));
/** True while a page is broken: loops that write element transforms (magnetic buttons) must leave them alone. */
export const isBreaking = () => typeof document !== "undefined" && document.documentElement.classList.contains("breaking");
