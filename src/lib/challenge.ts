/**
 * "Challenge this": anyone can dispute a claim on the site. Nothing is stored here. The composer
 * (components/overlay/Challenge.tsx) fills in a GitHub discussion (or an email) and the visitor posts it from
 * their own account, so there's no database to spam and every challenge is public where the work already lives.
 */

export const CHALLENGE = {
  repo: "Onkarbytes/build-break-understand",
  /** "discussions" (switched on in the repo's settings, Q&A category) or "issues". */
  github: "discussions" as "discussions" | "issues",
  /** Discussion category slug. Q&A lets the author mark the reply that settles it as the answer. */
  category: "q-a",
  /** A public address for challenges by email. Empty hides the email option. */
  email: "",
};

/** What a challenge is about. `code` goes into the report number, so one claim always gets the same one. */
export interface ChallengeTarget {
  /** The words being disputed: a selection, a failure, a log line. Empty means the page as a whole. */
  quote?: string;
  /** Page or part title, e.g. "Break Log #1: the site, under review". */
  title: string;
  /** Absolute or site path; made absolute when the report is written. */
  url: string;
  /** Short note on where exactly, e.g. "Failure F-006" or "Video at 1:42". */
  where?: string;
  /** Pre-picked reason (see REASONS). */
  reason?: Reason;
  /** The selected text on the page, so the composer can draw a revision cloud around it (and follow it on scroll). */
  range?: Range;
}

export type Reason = "wrong" | "better" | "evidence" | "help";
export const REASONS: { key: Reason; label: string; tag: string; hint: string }[] = [
  { key: "wrong", label: "It's wrong", tag: "Wrong", hint: "The claim is incorrect. Say what's true instead." },
  { key: "better", label: "There's a better way", tag: "Better way", hint: "It works, but there's a sounder method." },
  { key: "evidence", label: "It needs evidence", tag: "Evidence", hint: "It might be right, but nothing backs it up." },
  { key: "help", label: "I can help", tag: "Help", hint: "You know how to fix or finish it." },
];

/** Opens the composer from anywhere (it listens in the root overlay). */
export const openChallenge = (t: ChallengeTarget) => window.dispatchEvent(new CustomEvent<ChallengeTarget>("bbu:challenge", { detail: t }));

/**
 * Anomaly report number: FNV-1a over the page address and the quote, in base 36. The same claim on the same page
 * always gets the same number, so two people challenging it end up on one thread when they search for it.
 */
export function reportId(url: string, quote = "") {
  let h = 0x811c9dc5;
  for (const c of `${url.replace(/[?#].*$/, "")}|${quote.trim().toLowerCase()}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return `AR-${((h >>> 0) % 1679616).toString(36).toUpperCase().padStart(4, "0")}`;
}

export interface Report extends ChallengeTarget { id: string; reason: Reason; argument: string; source: string }

/**
 * A link that scrolls to the quoted words and highlights them (a text fragment, #:~:text=start,end), so whoever
 * answers lands on the exact sentence. Browsers without support just open the page.
 */
export function quoteLink(url: string, quote = "") {
  const words = quote.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length < 2 || /#/.test(url)) return url;
  // "-" is the fragment's own separator; brackets would end the Markdown link the address sits in
  const enc = (s: string) => encodeURIComponent(s).replace(/[-()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const frag = words.length <= 8 ? enc(words.join(" ")) : `${enc(words.slice(0, 4).join(" "))},${enc(words.slice(-4).join(" "))}`;
  return `${url}#:~:text=${frag}`;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const abs = (url: string) => (/^https?:\/\//.test(url) ? url : `${typeof window === "undefined" ? "" : window.location.origin}${url}`);

export function reportTitle(r: Report) {
  const tag = REASONS.find((x) => x.key === r.reason)?.tag ?? "Challenge";
  const about = r.quote ? `"${clip(r.quote.replace(/\s+/g, " "), 70)}"` : r.title;
  return clip(`[${tag}] ${about} (${r.id})`, 120);
}

/** The report as Markdown, ready to post. Quotes are kept short so the address stays under GitHub's limits. */
export function reportBody(r: Report, markdown = true) {
  const reason = REASONS.find((x) => x.key === r.reason)?.label ?? "";
  const q = clip(r.quote?.replace(/\s+/g, " ").trim() ?? "", 700);
  const url = abs(quoteLink(r.url, r.quote));
  const lines = markdown
    ? [
      `**Anomaly report ${r.id}** · ${reason}`,
      "",
      q ? `> ${q}` : `About the whole page.`,
      "",
      `**Where:** [${r.title}](${url})${r.where ? ` · ${r.where}` : ""}`,
      "",
      "**The case**",
      "",
      clip(r.argument.trim(), 3000) || "_(write your case here)_",
      ...(r.source.trim() ? ["", `**Evidence:** ${r.source.trim()}`] : []),
      "",
      "---",
      `<sub>Sent with "Challenge this" on Build Break Understand.</sub>`,
    ]
    : [
      `Anomaly report ${r.id} (${reason})`,
      "",
      q ? `Claim: "${q}"` : "About the whole page.",
      `Where: ${r.title}${r.where ? ` (${r.where})` : ""}`,
      url,
      "",
      clip(r.argument.trim(), 1400),
      ...(r.source.trim() ? ["", `Evidence: ${r.source.trim()}`] : []),
    ];
  return lines.join("\n");
}

export function githubUrl(r: Report) {
  const base = `https://github.com/${CHALLENGE.repo}`;
  const p = new URLSearchParams({ title: reportTitle(r), body: reportBody(r) });
  if (CHALLENGE.github === "discussions") { p.set("category", CHALLENGE.category); return `${base}/discussions/new?${p}`; }
  return `${base}/issues/new?${p}`;
}

/** Searches the repo's discussions for this report number, to see whether someone already raised it. */
export const githubSearchUrl = (id: string) =>
  `https://github.com/${CHALLENGE.repo}/${CHALLENGE.github === "discussions" ? "discussions" : "issues"}?${new URLSearchParams({ discussions_q: id, q: id })}`;

export function mailUrl(r: Report) {
  if (!CHALLENGE.email) return "";
  // encodeURIComponent, not URLSearchParams: mail apps show "+" literally
  return `mailto:${CHALLENGE.email}?subject=${encodeURIComponent(reportTitle(r))}&body=${encodeURIComponent(reportBody(r, false))}`;
}
