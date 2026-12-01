/**
 * Device tier for the landing. "lite" keeps the same scenes but drops the expensive parts:
 * fewer particles, a lighter planet, no post-processing (bloom, vignette, chromatic jolt) and 1x pixel ratio.
 *
 * Chosen once per visit, before the scene mounts:
 *   ?lite / ?full in the URL force a tier (and are remembered for the session).
 *   Save-Data, 4 GB of memory or less, or 4 CPU cores or less pick lite.
 * The PerformanceMonitor on the landing can also drop to lite mid-visit (post-processing off) when frames stay slow.
 */
export type Tier = "full" | "lite";

const KEY = "bbu:tier";

let cached: Tier | null = null;
/** The tier for this visit (computed once). */
export const tier = (): Tier => (cached ??= detectTier());

function detectTier(): Tier {
  if (typeof window === "undefined") return "full";
  const q = new URLSearchParams(window.location.search);
  const forced = q.has("lite") ? "lite" : q.has("full") ? "full" : null;
  try {
    if (forced) sessionStorage.setItem(KEY, forced);
    const kept = sessionStorage.getItem(KEY);
    if (kept === "lite" || kept === "full") return kept;
  } catch { /* storage blocked */ }
  if (forced) return forced;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return "lite";
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 4) return "lite";
  if (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 4) return "lite";
  return "full";
}

/** Particle budget for the probe: phones already get half; lite halves it again. */
export function particleCount(tier: Tier, small: boolean) {
  const base = small ? 38000 : 76000;
  return tier === "lite" ? Math.round(base * (small ? 0.5 : 0.4)) : base;
}
