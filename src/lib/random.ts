export const TAU = Math.PI * 2;
export const R = Math.random;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export type V3 = [number, number, number];
/** A point sampled on a probe part; a 4th value of 1 marks a hot (lime) particle. */
export type Sample = [number, number, number] | [number, number, number, number];
