import { Marked, type Token, type Tokens } from "marked";
import { parseVideo, videoHtml, type Video } from "./embeds";
import { sanitizeHtml } from "./sanitize";
import { fmtTime, marksIn, toSeconds, type Mark } from "./timestamps";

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
  // a post whose featured video is on YouTube: lines that start with a timestamp become its log (seek buttons; see
  // Recorder.tsx). Only YouTube's player can be told to seek, so other videos keep their lines as plain text.
  const marks: Mark[] = featured?.platform === "youtube" ? marksIn(body) : [];
  // lead: the featured video's placeholder, for pages that don't show it in the recorder
  return { lead: featured ? videoHtml(featured) : "", html: marks.length ? logLines(html) : html, videos, marks };
}

/**
 * "1:42 First break" at the start of a list item or paragraph becomes a seek button. Runs on sanitised HTML, and
 * what it adds is built only from the digits it matched, so post text can't put anything else into the page.
 */
function logLines(html: string) {
  return html
    .replace(/<(li|p)>\s*\[?((?:\d{1,2}:)?[0-5]?\d:[0-5]\d)\]?(?:\s*[—–:|-])?\s*/g, (all, tag: string, ts: string) => {
      const t = toSeconds(ts);
      if (Number.isNaN(t)) return all;
      const label = fmtTime(t);
      return `<${tag} class="tlog-line" data-t="${t}"><button type="button" class="tlog-ts" data-t="${t}" aria-label="Play from ${label}">${label}</button> `;
    })
    .replace(/<(ul|ol)>(\s*<li class="tlog-line")/g, '<$1 class="tlog">$2');
}

export const wordCount = (body: string) => body.split(/\s+/).filter(Boolean).length;
