---
title: "Break Log #N: what the video covers"
date: 2026-12-01
summary: "One line: what was built, what broke on camera, what was learned."
tags: [break-log]
video: https://www.youtube.com/watch?v=VIDEO_ID
# Failures caught on camera: `t` is the moment it happens in the video (m:ss), so it shows on the tape.
failures:
  - what: "What broke, in one line"
    why: "Why it broke, as far as you know."
    fix: "What changed (leave empty while it's still broken)."
    status: broke   # fixed | broke | unsolved
    area: Rendering
    t: "4:12"
draft: true
---

A short intro: what the video is about.

## Log

Every line that starts with a timestamp becomes a mark on the tape and a button that jumps the video there.
Write them the way YouTube chapters are written: 1:42, 01:42 or 1:02:03.

- 0:00 Cold open
- 1:42 First build
- 4:12 It breaks
- 9:30 The fix

## What I learned

Normal Markdown from here on.
