import { Marked, type Token, type Tokens } from "marked";
import { parseVideo, videoHtml, type Video } from "./embeds";
import { sanitizeHtml } from "./sanitize";

/** A paragraph that is nothing but one YouTube/Instagram link becomes an embed. */
function videoOf(tokens: Token[]): Video | null {
  const only = tokens.filter((t) => !(t.type === "text" && !t.raw.trim()));
  if (only.length !== 1) return null;
  const t = only[0];
  const url = t.type === "link" ? (t as Tokens.Link).href : t.type === "text" ? t.raw.trim() : "";
  return url ? parseVideo(url) : null;
}

/** Every video linked on its own line in a Markdown body, in order (used to fill the videos table). */
export function videosIn(body: string): Video[] {
  const out: Video[] = [];
  new Marked().walkTokens(new Marked().lexer(body), (t) => {
    if (t.type === "paragraph") { const v = videoOf((t as Tokens.Paragraph).tokens); if (v) out.push(v); }
  });
  return out;
}

/**
 * Markdown to safe HTML. Order matters:
 *   1. marked renders the author's Markdown, with each video paragraph replaced by an inert <bbu-embed data-i="n"> marker;
 *   2. the sanitiser strips anything outside its allow-list (raw <script>, onerror=, javascript: links...);
 *   3. only then are the markers swapped for the embed HTML, which this code builds from validated video ids.
 */
export function renderMarkdown(body: string, featured: Video | null = null) {
  const found: Video[] = [];
  const md = new Marked({
    gfm: true,
    renderer: {
      paragraph({ tokens }: Tokens.Paragraph) {
        const v = videoOf(tokens);
        if (!v) return false;
        found.push(v);
        return `<bbu-embed data-i="${found.length - 1}"></bbu-embed>\n`;
      },
    },
  });
  const clean = sanitizeHtml(md.parse(body, { async: false }) as string);
  const html = clean.replace(/<bbu-embed data-i="(\d{1,3})"><\/bbu-embed>/g, (_, i: string) => (found[+i] ? videoHtml(found[+i]) : ""))
    .replace(/<\/?bbu-embed[^>]*>/g, "");
  const videos = [featured, ...found].filter((v): v is Video => !!v).filter((v, i, a) => a.findIndex((x) => x.url === v.url) === i);
  return { html: (featured ? videoHtml(featured) : "") + html, videos };
}

export const wordCount = (body: string) => body.split(/\s+/).filter(Boolean).length;
