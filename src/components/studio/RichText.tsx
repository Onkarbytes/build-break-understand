"use client";
import type { Editor, Range } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseVideo } from "@/lib/embeds";
import { api } from "./api";
import { SlashCommands, type SlashItem, type SlashState } from "./Slash";
import { useToast } from "./Toast";
import { VideoEmbed } from "./VideoNode";

type Pop = null | "link" | "video";

const I = {
  bold: "M4 2.5h4.5a2.75 2.75 0 0 1 0 5.5H4zM4 8h5a2.75 2.75 0 0 1 0 5.5H4z",
  italic: "M10 2.5H6.5M9.5 13.5H6M9 2.5 7 13.5",
  strike: "M3 8h10M10.8 4.5C10.3 3.4 9.2 2.7 8 2.7c-1.7 0-3 1-3 2.4 0 2.6 6 1.9 6 5 0 1.4-1.3 2.4-3 2.4-1.4 0-2.6-.7-3-1.9",
  code: "M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5",
  link: "M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.3-2.3a2.6 2.6 0 0 0-3.7-3.7l-.8.8M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.2 9.1a2.6 2.6 0 0 0 3.7 3.7l.8-.8",
  ul: "M6 4h8M6 8h8M6 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01",
  ol: "M6.5 4h7.5M6.5 8h7.5M6.5 12h7.5M2 3l1-.5V6M2 9.5c.3-.4 1.7-.6 1.7.4 0 .8-1.7 1.4-1.7 2.1h1.8",
  quote: "M3 4v8M6.5 5h7M6.5 8h7M6.5 11h4",
  block: "M2.5 2.5h11v11h-11zM5 6l2 2-2 2M8.5 10.5H11",
  hr: "M2 8h12",
  image: "M2 3h12v10H2zM2 11l4-4 3 3 2-2 3 3M10.5 6.2h.01",
  video: "M2 4h9v8H2zM11 7l3-2v6l-3-2",
};
const Svg = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" aria-hidden="true"><path d={d} /></svg>;

export default function RichText({ value, onChange, onPickImage }: {
  value: string;
  onChange: (md: string) => void;
  onPickImage: (insert: (url: string, alt?: string) => void) => void;
}) {
  const toast = useToast();
  const [slash, setSlash] = useState<SlashState>(null);
  const [slashIdx, setSlashIdx] = useState(0);
  const [pop, setPop] = useState<Pop>(null);
  const slashRef = useRef({ slash, slashIdx });
  slashRef.current = { slash, slashIdx };
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const pickRef = useRef(onPickImage);
  pickRef.current = onPickImage;

  const uploadInto = useCallback(async (editor: Editor, files: File[], pos?: number) => {
    for (const f of files) {
      try {
        const m = await api.upload(f);
        const node = { type: "image", attrs: { src: m.url, alt: "" } };
        if (pos !== undefined) editor.chain().focus().insertContentAt(pos, node).run();
        else editor.chain().focus().insertContent(node).run();
        toast(`Uploaded ${m.name}.`);
      } catch (e) { toast(`${f.name}: ${(e as Error).message}`, "error"); }
    }
  }, [toast]);

  const slashItems = useCallback((query: string): SlashItem[] => {
    const all: SlashItem[] = [
      { id: "h2", title: "Heading", hint: "Section title", run: (e, r) => e.chain().focus().deleteRange(r).setNode("heading", { level: 2 }).run() },
      { id: "h3", title: "Subheading", hint: "Smaller title", run: (e, r) => e.chain().focus().deleteRange(r).setNode("heading", { level: 3 }).run() },
      { id: "ul", title: "Bulleted list", hint: "Simple list", run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
      { id: "ol", title: "Numbered list", hint: "Steps in order", run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run() },
      { id: "quote", title: "Quote", hint: "Quote or callout", run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run() },
      { id: "code", title: "Code block", hint: "Code, logs or output", run: (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run() },
      { id: "hr", title: "Divider", hint: "Horizontal line", run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
      { id: "image", title: "Image", hint: "Upload or pick from media", run: (e, r) => { e.chain().focus().deleteRange(r).run(); pickRef.current((src, alt) => e.chain().focus().setImage({ src, alt: alt ?? "" }).run()); } },
      { id: "video", title: "Video", hint: "YouTube or Instagram link", run: (e, r) => { e.chain().focus().deleteRange(r).run(); setPop("video"); } },
    ];
    const q = query.toLowerCase();
    return all.filter((i) => !q || i.title.toLowerCase().includes(q) || i.id.startsWith(q));
  }, []);

  const extensions = useMemo(() => [
    StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noreferrer" } } }),
    Image.configure({ HTMLAttributes: { class: "st-img" } }),
    Placeholder.configure({
      placeholder: ({ node }) => node.type.name === "heading" ? "Heading" : "Write, or type / for headings, images, video and more",
    }),
    VideoEmbed,
    Markdown,
    SlashCommands.configure({
      items: slashItems,
      onState: (s) => { setSlash(s); if (!s) setSlashIdx(0); },
      onKey: (e) => {
        const { slash: s, slashIdx: i } = slashRef.current;
        if (!s?.items.length) return false;
        if (e.key === "ArrowDown") { setSlashIdx((i + 1) % s.items.length); return true; }
        if (e.key === "ArrowUp") { setSlashIdx((i - 1 + s.items.length) % s.items.length); return true; }
        if (e.key === "Enter") { s.command(s.items[Math.min(i, s.items.length - 1)]); return true; }
        return false;
      },
    }),
  ], [slashItems]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: value,
    contentType: "markdown",
    editorProps: {
      attributes: { class: "st-prose", "aria-label": "Post body" },
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (files.length && editorRef.current) { uploadInto(editorRef.current, files); return true; }
        const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
        if (parseVideo(text) && editorRef.current) {
          editorRef.current.chain().focus().insertContent({ type: "video", attrs: { url: text } }).run();
          return true;
        }
        return false;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (moved || !files.length || !editorRef.current) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        uploadInto(editorRef.current, files, pos);
        return true;
      },
    },
    onUpdate: ({ editor }) => onChangeRef.current(editor.getMarkdown()),
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  useEffect(() => { setSlashIdx(0); }, [slash?.items.length]);

  if (!editor) return <div className="st-prose is-loading" aria-busy="true" />;

  return (
    <div className="st-rich">
      <Toolbar editor={editor} pop={pop} setPop={setPop} onPickImage={onPickImage} />
      <EditorContent editor={editor} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPop("link"); } }} />
      {slash && slash.items.length > 0 && slash.rect && (
        <div className="st-slash" role="listbox" aria-label="Insert" style={{ top: slash.rect.bottom + 8, left: slash.rect.left }}>
          {slash.items.map((it, i) => (
            <button key={it.id} type="button" role="option" aria-selected={i === slashIdx}
              onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setSlashIdx(i)} onClick={() => slash.command(it)}>
              <b>{it.title}</b><span>{it.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Toolbar({ editor, pop, setPop, onPickImage }: {
  editor: Editor; pop: Pop; setPop: (p: Pop) => void; onPickImage: (insert: (url: string, alt?: string) => void) => void;
}) {
  const toast = useToast();
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"), italic: e.isActive("italic"), strike: e.isActive("strike"), code: e.isActive("code"),
      link: e.isActive("link"), ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), quote: e.isActive("blockquote"),
      block: e.isActive("codeBlock"), h2: e.isActive("heading", { level: 2 }), h3: e.isActive("heading", { level: 3 }),
      href: (e.getAttributes("link").href as string) ?? "",
    }),
  });
  const btn = (key: keyof typeof I, label: string, active: boolean, run: () => void) => (
    <button type="button" className="st-tool" aria-label={label} title={label} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={run}><Svg d={I[key]} /></button>
  );
  const blockValue = st.h2 ? "h2" : st.h3 ? "h3" : "p";
  return (
      <div className="st-toolbar" role="toolbar" aria-label="Formatting">
      <select aria-label="Text style" value={blockValue} onChange={(e) => {
        const v = e.target.value; const c = editor.chain().focus();
        (v === "p" ? c.setParagraph() : c.setNode("heading", { level: v === "h2" ? 2 : 3 })).run();
      }}>
        <option value="p">Paragraph</option><option value="h2">Heading</option><option value="h3">Subheading</option>
      </select>
      <span className="st-tsep" />
      {btn("bold", "Bold (Ctrl+B)", st.bold, () => editor.chain().focus().toggleBold().run())}
      {btn("italic", "Italic (Ctrl+I)", st.italic, () => editor.chain().focus().toggleItalic().run())}
      {btn("strike", "Strikethrough", st.strike, () => editor.chain().focus().toggleStrike().run())}
      {btn("code", "Inline code", st.code, () => editor.chain().focus().toggleCode().run())}
      {btn("link", "Link (Ctrl+K)", st.link, () => setPop(pop === "link" ? null : "link"))}
      <span className="st-tsep" />
      {btn("ul", "Bulleted list", st.ul, () => editor.chain().focus().toggleBulletList().run())}
      {btn("ol", "Numbered list", st.ol, () => editor.chain().focus().toggleOrderedList().run())}
      {btn("quote", "Quote", st.quote, () => editor.chain().focus().toggleBlockquote().run())}
      {btn("block", "Code block", st.block, () => editor.chain().focus().toggleCodeBlock().run())}
      {btn("hr", "Divider", false, () => editor.chain().focus().setHorizontalRule().run())}
      <span className="st-tsep" />
      {btn("image", "Image", false, () => onPickImage((src, alt) => editor.chain().focus().setImage({ src, alt: alt ?? "" }).run()))}
      {btn("video", "YouTube or Instagram video", false, () => setPop(pop === "video" ? null : "video"))}
      {pop && <UrlPop kind={pop} initial={pop === "link" ? st.href : ""} onClose={() => { setPop(null); editor.commands.focus(); }}
        onSubmit={(url) => {
          if (pop === "link") {
            if (!url) editor.chain().focus().extendMarkRange("link").unsetLink().run();
            else if (editor.state.selection.empty && !st.link) editor.chain().focus().insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }).run();
            else editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
          } else {
            if (!parseVideo(url)) { toast("That isn't a YouTube or Instagram video link.", "error"); return false; }
            editor.chain().focus().insertContent({ type: "video", attrs: { url } }).run();
          }
          setPop(null); return true;
        }} />}
    </div>
  );
}

function UrlPop({ kind, initial, onSubmit, onClose }: { kind: "link" | "video"; initial: string; onSubmit: (url: string) => boolean; onClose: () => void }) {
  const [url, setUrl] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  return (
    <form className="st-pop" onSubmit={(e) => { e.preventDefault(); onSubmit(url.trim()); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <label>
        <span>{kind === "link" ? "Link address" : "YouTube or Instagram link"}</span>
        <input ref={ref} type="url" inputMode="url" placeholder={kind === "link" ? "https://" : "https://youtube.com/watch?v=…"} value={url} onChange={(e) => setUrl(e.target.value)} />
      </label>
      <div>
        <button type="submit" className="st-btn is-primary is-small">{kind === "link" ? (url ? "Apply link" : "Remove link") : "Insert video"}</button>
        <button type="button" className="st-btn is-small" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
