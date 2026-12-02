/**
 * Video moments, written the way YouTube chapters are: "1:42", "01:42" or "1:02:03".
 * A list item or paragraph in a post that starts with one becomes a line of the video's log (see render.ts),
 * and `?t=` on a post's address (?t=102, ?t=1:42 or ?t=1m42s) opens the log at that moment.
 */
export const TIMESTAMP = /^(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)$/;

/** "1:42" -> 102, "1:02:03" -> 3723. NaN when it isn't a timestamp. */
export function toSeconds(ts: string): number {
  const m = TIMESTAMP.exec(ts.trim());
  if (!m) return NaN;
  return (m[1] ? Number(m[1]) * 3600 : 0) + Number(m[2]) * 60 + Number(m[3]);
}

/** 102 -> "1:42", 3723 -> "1:02:03". */
export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

/** A `?t=` value in any of the usual shapes: "102", "1:42", "1m42s", "1h2m3s". NaN when it's none of them. */
export function parseT(raw: string | null | undefined): number {
  if (!raw) return NaN;
  const v = raw.trim();
  if (/^\d{1,6}$/.test(v)) return Number(v);
  if (TIMESTAMP.test(v)) return toSeconds(v);
  const m = /^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,2})s)?$/.exec(v);
  if (!m || !(m[1] || m[2] || m[3])) return NaN;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** One line of a video log. */
export interface Mark { t: number; label: string; text: string }

/**
 * Lines of a Markdown body that start with a timestamp: "- 1:42 First break", "1:42 — First break", "[1:42] First break".
 * Used for counts and the recorder tape; render.ts turns the same lines into seek buttons.
 */
export const LINE = /^\s*(?:[-*+]\s+|\d+[.)]\s+)?\[?((?:\d{1,2}:)?[0-5]?\d:[0-5]\d)\]?\s*(?:[—–:|-]\s*)?(.+)$/;

export function marksIn(body: string): Mark[] {
  const out: Mark[] = [];
  let fence = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    const m = LINE.exec(line);
    if (!m) continue;
    const t = toSeconds(m[1]);
    if (Number.isNaN(t)) continue;
    // plain text for the tape's labels: strip the Markdown that's likely on a log line
    const text = m[2].replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`~]/g, "").trim();
    out.push({ t, label: fmtTime(t), text: text.slice(0, 140) });
  }
  return out.sort((a, b) => a.t - b.t).slice(0, 200);
}
