"use client";
import { Extension, type Editor, type Range } from "@tiptap/core";
import Suggestion from "@tiptap/suggestion";

export type SlashItem = { id: string; title: string; hint: string; run: (editor: Editor, range: Range) => void };
export type SlashState = { items: SlashItem[]; rect: DOMRect | null; command: (item: SlashItem) => void } | null;

/** "/" menu. The React side (RichText) renders it; this extension only feeds it state and keys. */
export const SlashCommands = Extension.create<{
  items: (query: string) => SlashItem[];
  onState: (s: SlashState) => void;
  onKey: (e: KeyboardEvent) => boolean;
}>({
  name: "slashCommands",
  addOptions() { return { items: () => [], onState: () => {}, onKey: () => false }; },
  addProseMirrorPlugins() {
    const o = this.options;
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        char: "/",
        startOfLine: true,
        items: ({ query }) => o.items(query),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => ({
          onStart: (p) => o.onState({ items: p.items, rect: p.clientRect?.() ?? null, command: p.command }),
          onUpdate: (p) => o.onState({ items: p.items, rect: p.clientRect?.() ?? null, command: p.command }),
          onKeyDown: ({ event }) => { if (event.key === "Escape") { o.onState(null); return true; } return o.onKey(event); },
          onExit: () => o.onState(null),
        }),
      }),
    ];
  },
});
