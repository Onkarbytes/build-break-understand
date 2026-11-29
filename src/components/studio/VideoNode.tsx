"use client";
import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { parseVideo } from "@/lib/embeds";

/**
 * A YouTube or Instagram embed inside the editor. In Markdown it is just the URL on its own line,
 * which is exactly what src/lib/content.ts turns into an embed on the site.
 */
function VideoView({ node, deleteNode, selected }: ReactNodeViewProps) {
  const v = parseVideo(String(node.attrs.url));
  return (
    <NodeViewWrapper className={`st-video${selected ? " is-selected" : ""}`} data-drag-handle>
      <div className="st-video-frame">
        {v?.platform === "youtube" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        ) : (
          <span className="st-video-ig">Instagram {v?.kind === "reel" ? "reel" : "post"}</span>
        )}
        <span className="st-video-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg></span>
      </div>
      <div className="st-video-cap">
        <span>{v ? (v.platform === "youtube" ? "YouTube" : "Instagram") : "Video"}: {String(node.attrs.url)}</span>
        <button type="button" className="st-btn is-small" onClick={deleteNode}>Remove</button>
      </div>
    </NodeViewWrapper>
  );
}

const LINE = /^[ \t]*(https?:\/\/[^\s]+)[ \t]*(?:\n|$)/;

export const VideoEmbed = Node.create({
  name: "video",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() { return { url: { default: "" } }; },
  parseHTML() { return [{ tag: "div[data-video]", getAttrs: (el) => ({ url: (el as HTMLElement).getAttribute("data-video") }) }]; },
  renderHTML({ HTMLAttributes }) { return ["div", mergeAttributes({ "data-video": HTMLAttributes.url })]; },
  addNodeView() { return ReactNodeViewRenderer(VideoView); },

  markdownTokenizer: {
    name: "video",
    level: "block",
    start: (src: string) => {
      const m = /^[ \t]*https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be|instagram\.com)\//m.exec(src);
      return m ? m.index : -1;
    },
    tokenize: (src: string) => {
      const m = LINE.exec(src);
      if (!m || !parseVideo(m[1])) return undefined;
      return { type: "video", raw: m[0], url: m[1] } as never;
    },
  },
  parseMarkdown: (token) => ({ type: "video", attrs: { url: String((token as { url?: string }).url ?? "") } }),
  renderMarkdown: (node: { attrs?: { url?: string } }) => `${node.attrs?.url ?? ""}`,
});
