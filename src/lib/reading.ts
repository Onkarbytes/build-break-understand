/**
 * Reading mode: the site without WebGL. The landing becomes a drawing set (a general arrangement of the probe and
 * one sheet per module), and each module page shows a drawing of its part instead of the 3D stage. Kept in a
 * cookie so the server can render the right home page; a script in the root layout sets html.reading before the
 * first paint so nothing flashes.
 */
export const READ_COOKIE = "bbu-read";

/** Inline in <head>: html.reading from the cookie, before anything paints. */
export const READ_BOOT = `try{if(/(?:^|;\\s*)${READ_COOKIE}=1/.test(document.cookie))document.documentElement.classList.add("reading")}catch(e){}`;

export const isReading = () => typeof document !== "undefined" && document.documentElement.classList.contains("reading");

/** Switches reading mode in this browser (a year-long cookie) and tells the page (bbu:read). */
export function setReading(on: boolean) {
  document.cookie = on ? `${READ_COOKIE}=1; Path=/; Max-Age=31536000; SameSite=Lax` : `${READ_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  document.documentElement.classList.toggle("reading", on);
  window.dispatchEvent(new CustomEvent("bbu:read", { detail: on }));
}
