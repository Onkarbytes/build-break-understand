import sanitize from "sanitize-html";

/**
 * Allow-list sanitiser for post HTML (Markdown output), using sanitize-html (htmlparser2), which runs in the
 * Cloudflare Workers runtime. (isomorphic-dompurify was tried first: on the server it needs jsdom, which fails
 * to load in Workers and pushes the Worker past the 3 MB free-plan limit.)
 *
 * Anything not listed is removed: <script>, <style>, <iframe>, <form>, <svg>, event handlers (onerror=...),
 * style attributes, `javascript:` / `data:` / `vbscript:` URLs, protocol-relative URLs, and HTML comments.
 * Video embeds are not written by authors: render.ts swaps a <bbu-embed> marker for trusted HTML after this runs.
 */
const OPTIONS: sanitize.IOptions = {
  allowedTags: [
    "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "del", "ins", "mark",
    "sub", "sup", "small", "abbr", "blockquote", "ul", "ol", "li", "dl", "dt", "dd", "pre", "code", "kbd", "samp",
    "a", "img", "figure", "figcaption", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
    "details", "summary", "span", "input", "bbu-embed",
  ],
  allowedAttributes: {
    a: ["href", "title"],
    img: ["src", "alt", "title", "width", "height"],
    abbr: ["title"],
    ol: ["start", "reversed"],
    th: ["colspan", "rowspan", "align"],
    td: ["colspan", "rowspan", "align"],
    code: ["class"],
    input: ["type", "checked", "disabled"],
    "bbu-embed": ["data-i"],
  },
  // Only Markdown's code-language classes survive, so posts can't borrow the site's own UI classes.
  allowedClasses: { code: [/^language-[\w-]{1,30}$/] },
  allowedSchemes: ["https", "http", "mailto"],
  allowedSchemesByTag: { img: ["https"] },
  allowedSchemesAppliedToAttributes: ["href", "src"],
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  // Drop these with their contents, not just the tags.
  nonTextTags: ["script", "style", "textarea", "option", "noscript", "iframe", "object", "embed", "svg", "math", "template"],
  enforceHtmlBoundary: false,
  parseStyleAttributes: false,
  transformTags: {
    a: (tag, attribs) => {
      const href = attribs.href ?? "";
      return /^https?:\/\//i.test(href)
        ? { tagName: "a", attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer" } }
        : { tagName: "a", attribs };
    },
    // Images: https or a path on this site only. Anything else (x, //host, data:) loses the image entirely.
    img: (tag, attribs) => /^(?:https:\/\/|\/(?!\/))/i.test(attribs.src ?? "")
      ? { tagName: "img", attribs: { ...attribs, loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" } }
      : { tagName: "span", attribs: {} },
    // Markdown task lists only: a disabled checkbox, never a live form field.
    input: (tag, attribs) => attribs.type === "checkbox"
      ? { tagName: "input", attribs: { type: "checkbox", disabled: "", ...(attribs.checked !== undefined ? { checked: "" } : {}) } }
      : { tagName: "span", attribs: {} },
  },
  exclusiveFilter: (frame) => frame.tag === "bbu-embed" && !/^\d{1,3}$/.test(frame.attribs["data-i"] ?? ""),
};
// The attributes added by transformTags above must also be allowed, or the filter strips them again.
OPTIONS.allowedAttributes = {
  ...(OPTIONS.allowedAttributes as Record<string, sanitize.AllowedAttribute[]>),
  a: ["href", "title", "target", "rel"],
  img: ["src", "alt", "title", "width", "height", "loading", "decoding", "referrerpolicy"],
};

/** Site-relative image paths (/posts/x.jpg) are allowed too; sanitize-html's scheme list only covers absolute URLs. */
export function sanitizeHtml(html: string): string {
  return sanitize(html, OPTIONS);
}
