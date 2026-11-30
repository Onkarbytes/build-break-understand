# Content

Everything on the Projects, Research and Journal pages comes from Markdown files in this folder.

```
content/projects/my-project.md
content/research/my-question.md
content/journal/what-happened.md
```

## Writing a post

**The easy way:** set `STUDIO_PASSWORD` in `.env.local` (see `.env.example`), run `npm run dev`, open
http://localhost:3000/studio and sign in. Click **New post**, pick a section,
and write. Studio autosaves the Markdown file here for you, and images go to `public/posts/`. Press **Publish**,
then commit and push the new files.

**By hand:** copy the matching file from `_templates/` into the right folder and edit it.

- New posts start as `draft: true`. Drafts show under `npm run dev` but are left out of production builds.
  Press Publish in Studio (or set `draft: false`) to publish.
- Paste a YouTube or Instagram link **on its own line** to embed it. The `video` field puts one at the top, and `cover` sets a cover image.
  Embeds load only when the reader clicks them.
- Files and folders starting with `_` or `.` are ignored.

Ground rule: only real work goes here. If it isn't built, measured or written yet, it doesn't get an entry.
