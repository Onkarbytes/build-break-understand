/**
 * Easter eggs, shared by every page. Finding one calls award(); the overlay (components/overlay/EggToast) shows the toast.
 * What's been found lives in localStorage (bbu:eggs), so the count carries across pages and visits.
 */
export const EGGS: Record<string, { text: string; hint: string }> = {
  astronaut: { text: "Found a lost astronaut. They're fine, they just like the view.", hint: "Someone is drifting near the planet." },
  station: { text: "Uplink test received. Hello from the ground.", hint: "The ground station answers persistence." },
  blueprint: { text: "Blueprint mode. Enter the code again to switch it off.", hint: "An old cheat code still works on the landing." },
  spin: { text: "Easy. It's the only planet in this scene.", hint: "The planet can only take so much spin." },
  root: { text: "Permission denied. Nobody gets root here, not even the person who built it.", hint: "Ask the console for more power than it should give you." },
  escape: { text: "Escape velocity. That part is in orbit now, and it'll fall back eventually.", hint: "Break a page, then throw something hard enough." },
};
export const EGG_TOTAL = Object.keys(EGGS).length;

const KEY = "bbu:eggs";
/** Eggs that would fire every frame while the condition holds: reported once per visit, not on every repeat. */
const ONCE = new Set(["spin", "escape"]);
const seen = new Set<string>();

export function foundEggs(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x in EGGS) : [];
  } catch { return []; }
}

export interface EggEvent { id: string; text: string; n: number; total: number; fresh: boolean }

/** Report an egg. A new one is saved; the toast shows either way, except repeats of the ONCE eggs. */
export function award(id: string) {
  if (!(id in EGGS) || typeof window === "undefined") return;
  const found = foundEggs();
  const fresh = !found.includes(id);
  if (fresh) { try { localStorage.setItem(KEY, JSON.stringify([...found, id])); } catch { /* storage blocked */ } }
  if (ONCE.has(id) && (seen.has(id) || !fresh)) { seen.add(id); return; }
  seen.add(id);
  const n = fresh ? found.length + 1 : found.length;
  window.dispatchEvent(new CustomEvent<EggEvent>("bbu:egg", { detail: { id, text: EGGS[id].text, n, total: EGG_TOTAL, fresh } }));
}
