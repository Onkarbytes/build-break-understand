import { MODULES } from "./probe";

/**
 * What this visitor has done on the site, kept only in their own browser (localStorage), never sent anywhere.
 * The mission patch and the console's whoami read it.
 */
const K = { visited: "bbu:visited", first: "bbu:first", callsign: "bbu:callsign" };

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };

/** Record a page view: module pages count toward "modules visited". */
export function recordVisit(path: string) {
  if (!read(K.first)) write(K.first, new Date().toISOString().slice(0, 10));
  const slug = path.split("/")[1] ?? "";
  if (!MODULES.some((m) => m.slug === slug)) return;
  const v = visited();
  if (!v.includes(slug)) write(K.visited, JSON.stringify([...v, slug]));
}

export function visited(): string[] {
  try { const v = JSON.parse(read(K.visited) ?? "[]"); return Array.isArray(v) ? v.filter((s) => MODULES.some((m) => m.slug === s)) : []; } catch { return []; }
}

export const firstVisit = () => read(K.first) ?? new Date().toISOString().slice(0, 10);

const A = ["VOYAGER", "PIONEER", "KESTREL", "OSPREY", "LYRA", "VEGA", "NOVA", "HALO", "QUASAR", "TALON", "ORBIT", "ION", "RELAY", "PULSAR", "DRIFT", "EMBER"];
/** A random callsign, made once per browser. It identifies nobody; it's just a name for the patch. */
export function callsign() {
  const kept = read(K.callsign);
  if (kept) return kept;
  const n = crypto.getRandomValues(new Uint32Array(2));
  const cs = `${A[n[0] % A.length]}-${(n[1] % 900 + 100).toString()}`;
  write(K.callsign, cs);
  return cs;
}
