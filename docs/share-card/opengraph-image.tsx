import { ImageResponse } from "next/og";
import { BBU_MARK_ACCENT, BBU_MARK_BODY, BBU_MARK_VIEWBOX } from "@/components/BbuMark";

/* The link-preview card for every page: the brand line on obsidian with the monogram. Built once at build time. */
export const alt = "Build. Break. Understand. An independent engineering journey.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const C = { obsidian: "#111315", bone: "#E9E7E0", graphite: "#80868A", signal: "#1F6BFF", signalText: "#6A9DFF" };

/** Space Grotesk from Google Fonts as TTF (what the image renderer reads). Falls back to the default font offline. */
async function font(weight: number, text: string) {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@${weight}&text=${encodeURIComponent(text)}`)).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch { return null; }
}

export default async function Image() {
  const words = ["Build.", "Break.", "Understand"];
  const small = "BUILD BREAK UNDERSTAND · AN INDEPENDENT ENGINEERING JOURNEY · BUILT IN PUBLIC";
  const [bold, medium] = await Promise.all([font(700, words.join("") + "."), font(500, small)]);
  const fonts = [bold && { name: "Space Grotesk", data: bold, weight: 700 as const }, medium && { name: "Space Grotesk", data: medium, weight: 500 as const }].filter(Boolean) as { name: string; data: ArrayBuffer; weight: 500 | 700 }[];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 64px", background: C.obsidian, color: C.bone, fontFamily: "Space Grotesk", backgroundImage: "linear-gradient(rgba(233,231,224,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(233,231,224,.035) 1px, transparent 1px)", backgroundSize: "48px 48px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="40" height="49" viewBox={BBU_MARK_VIEWBOX}><path d={BBU_MARK_BODY} fill={C.bone} fillRule="evenodd" /><path d={BBU_MARK_ACCENT} fill={C.signal} /></svg>
          <span style={{ fontSize: 20, fontWeight: 500, letterSpacing: 6 }}>BUILD BREAK UNDERSTAND</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 132, fontWeight: 700, lineHeight: 0.9, letterSpacing: -5 }}>
          <span>{words[0]}</span>
          <span style={{ color: C.graphite, marginLeft: 90 }}>{words[1]}</span>
          <span style={{ marginLeft: 36 }}>{words[2]}<span style={{ color: C.signal }}>.</span></span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 18, fontWeight: 500, letterSpacing: 3, color: C.signalText }}>
          <span>AN INDEPENDENT ENGINEERING JOURNEY</span>
          <span style={{ color: C.graphite }}>BUILT IN PUBLIC</span>
        </div>
      </div>
    ),
    { ...size, fonts: fonts.length ? fonts : undefined },
  );
}
