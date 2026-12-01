/** Brand colours shared by CSS and WebGL. The signal blue comes from the BBU monogram's accent stroke. */
export const BRAND = {
  obsidian: 0x111315,
  bone: 0xe9e7e0,
  graphite: 0x777d80,
  signal: 0x1f6bff,
} as const;
/** Signal colour for additive particles, lifted slightly so it reads on black. */
export const SIGNAL_GLSL = "vec3(0.2, 0.5, 1.0)";
/** Site version shown in the landing HUD and footer. Bump it in one place. */
export const VERSION = "0.4";
