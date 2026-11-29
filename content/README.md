# Content

Everything on the Projects, Research and Journal pages comes from Markdown files in this folder.

```
content/projects/my-project.md
content/research/my-question.md
content/journal/what-happened.md
```

## Writing a post

**The easy way:** run `npm run dev` and open http://localhost:3000/keystatic. Pick Journal, Projects or
Research, fill in the fields, write, and save. Keystatic writes the Markdown file here for you, and images you
drop in go to `public/posts/`. Commit and push the new files to publish.

**By hand:** copy the matching file from `_templates/` into the right folder and edit it.

- New posts start as `draft: true`. Drafts show under `npm run dev` but are left out of production builds.
  Untick "Draft" (or set `draft: false`) to publish.
- Paste a YouTube or Instagram link **on its own line** to embed it. The `video` field puts one at the top.
  Embeds load only when the reader clicks them.
- Files and folders starting with `_` or `.` are ignored.

Ground rule: only real work goes here. If it isn't built, measured or written yet, it doesn't get an entry.
