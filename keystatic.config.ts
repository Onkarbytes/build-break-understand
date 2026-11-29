import { collection, config, fields } from "@keystatic/core";

/**
 * The writing desk at /keystatic. Every entry is saved as a Markdown file in content/,
 * so posts stay in git and src/lib/content.ts keeps rendering them.
 *
 * Storage:
 *   - local (default): edits write straight to the files on disk. Only runs under `npm run dev`.
 *   - github: set NEXT_PUBLIC_KEYSTATIC_REPO=owner/repo (plus the Keystatic GitHub app env vars)
 *     and the live site's /keystatic commits to that repo instead. See README "Posting".
 */
const repo = process.env.NEXT_PUBLIC_KEYSTATIC_REPO;
export const keystaticStorage = repo ? "github" : "local";

const DISCIPLINES = ["AI / ML", "Offensive security", "Computational physics", "Systems", "Simulation & robotics", "Hardware"];
const opts = (xs: string[]) => xs.map((x) => ({ label: x, value: x }));

const body = (label: string) =>
  fields.markdoc({
    label,
    extension: "md",
    options: {
      image: { directory: "public/posts", publicPath: "/posts/" },
    },
    description: "Paste a YouTube or Instagram link on its own line to embed the video.",
  });

const common = {
  title: fields.slug({
    name: { label: "Title", validation: { isRequired: true } },
    slug: { label: "URL slug", description: "The last part of the address, e.g. /journal/your-slug" },
  }),
  date: fields.date({ label: "Date", defaultValue: { kind: "today" }, validation: { isRequired: true } }),
  summary: fields.text({ label: "Summary", description: "One line. Shown in lists and link previews.", multiline: true }),
};

const video = fields.url({
  label: "Featured video",
  description: "Optional YouTube or Instagram link, shown at the top of the post.",
});
const tags = fields.array(fields.text({ label: "Tag" }), { label: "Tags", itemLabel: (p) => p.value });
const links = fields.array(
  fields.object({ label: fields.text({ label: "Label" }), url: fields.url({ label: "URL" }) }),
  { label: "Links", description: "Source code, papers, the video, anything the post points to.", itemLabel: (p) => p.fields.label.value || "Link" },
);
const draft = fields.checkbox({ label: "Draft", description: "Drafts are hidden on the live site.", defaultValue: true });

export default config({
  storage: repo ? { kind: "github", repo: repo as `${string}/${string}` } : { kind: "local" },
  ui: {
    brand: { name: "BBU · Posting" },
    navigation: { Posts: ["journal", "projects", "research"] },
  },
  collections: {
    journal: collection({
      label: "Journal",
      slugField: "title",
      path: "content/journal/*",
      format: { contentField: "body" },
      entryLayout: "content",
      columns: ["title", "date"],
      schema: { ...common, tags, video, links, draft, body: body("Entry") },
    }),
    projects: collection({
      label: "Projects",
      slugField: "title",
      path: "content/projects/*",
      format: { contentField: "body" },
      entryLayout: "content",
      columns: ["title", "date"],
      schema: {
        ...common,
        status: fields.select({ label: "Status", options: opts(["idea", "building", "shipped", "paused"]), defaultValue: "building" }),
        discipline: fields.select({ label: "Discipline", options: opts(DISCIPLINES), defaultValue: DISCIPLINES[0] }),
        tags, video, links, draft,
        body: body("Write-up"),
      },
    }),
    research: collection({
      label: "Research",
      slugField: "title",
      path: "content/research/*",
      format: { contentField: "body" },
      entryLayout: "content",
      columns: ["title", "date"],
      schema: {
        ...common,
        status: fields.select({ label: "Status", options: opts(["question", "investigating", "concluded"]), defaultValue: "question" }),
        discipline: fields.select({ label: "Discipline", options: opts(DISCIPLINES), defaultValue: DISCIPLINES[0] }),
        tags, video, links, draft,
        body: body("Notes"),
      },
    }),
  },
});
