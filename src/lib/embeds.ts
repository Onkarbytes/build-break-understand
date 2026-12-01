/**
 * Video embeds for posts. A YouTube or Instagram link on its own line in a post becomes an embed,
 * and so does an entry's `video` field. Both render as a light placeholder first; the real player
 * (youtube-nocookie / Instagram's embed page) only loads when the reader clicks, so posts stay fast
 * and nothing third-party runs until asked.
 */
export type Video = { platform: "youtube" | "instagram"; id: string; url: string; kind?: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function parseVideo(raw: string): Video | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.)/, "");
  if (host === "youtu.be") {
    const id = u.pathname.slice(1).split("/")[0];
    return /^[\w-]{11}$/.test(id) ? { platform: "youtube", id, url: `https://www.youtube.com/watch?v=${id}` } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const v = u.searchParams.get("v");
    const m = /^\/(?:shorts|embed|live)\/([\w-]{11})/.exec(u.pathname);
    const id = v ?? m?.[1];
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    return { platform: "youtube", id, url: u.pathname.startsWith("/shorts") ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`, kind: u.pathname.startsWith("/shorts") ? "short" : undefined };
  }
  if (host === "instagram.com") {
    const m = /^\/(p|reel|reels|tv)\/([\w-]+)/.exec(u.pathname);
    if (!m) return null;
    const kind = m[1] === "reels" ? "reel" : m[1];
    return { platform: "instagram", id: m[2], url: `https://www.instagram.com/${kind}/${m[2]}/`, kind };
  }
  return null;
}

/** Static HTML for a click-to-load embed. src/components/lab/Embeds.tsx swaps it for the player. */
export function videoHtml(v: Video): string {
  if (v.platform === "youtube") {
    const vertical = v.kind === "short";
    return `<figure class="embed embed-yt${vertical ? " is-vertical" : ""}">` +
      `<button type="button" class="embed-play" data-embed="${esc(`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0`)}" aria-label="Play the video">` +
      `<img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" loading="lazy" decoding="async" />` +
      `<span class="embed-btn" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>` +
      `<span class="embed-note">YouTube · loads on click</span></button>` +
      `<figcaption><a href="${esc(v.url)}" target="_blank" rel="noreferrer">Watch and comment on YouTube ↗</a></figcaption></figure>`;
  }
  const label = v.kind === "reel" ? "Reel" : "Post";
  return `<figure class="embed embed-ig">` +
    `<button type="button" class="embed-play" data-embed="${esc(`https://www.instagram.com/${v.kind}/${v.id}/embed/`)}" aria-label="Load the Instagram ${label.toLowerCase()}">` +
    `<span class="embed-ig-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r="1"/></svg></span>` +
    `<span class="embed-ig-t">Instagram ${label}</span>` +
    `<span class="embed-note">Loads on click</span></button>` +
    `<figcaption><a href="${esc(v.url)}" target="_blank" rel="noreferrer">Open and comment on Instagram ↗</a></figcaption></figure>`;
}
