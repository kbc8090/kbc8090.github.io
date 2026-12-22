# How to write a post

1. Add a file to this folder. Its name becomes the address: `my-first-post.md` ends up at zerix.net/blog/my-first-post/
2. Start it like this, with your own title and date:

```
---
title: My first post
date: 2026-12-31
---

Write whatever you like here.
```

3. Commit it. The post is on the site a minute or so later.

To change a post, edit its file. To remove one, delete its file.

Not finished yet? Add a line `draft: true` under the date. The post gets its page, so you can look at it, but the list and the feed leave it out until you remove that line.

## Formatting

| Type this | To get |
|---|---|
| `**bold**` | **bold** |
| `*italic*` | *italic* |
| `[a link](https://github.com)` | [a link](https://github.com) |
| `` `code` `` | `code` |
| `## A heading` | a heading |
| `- something` | a list |
| `> something` | a quote |

An empty line starts a new paragraph.

For a picture, put the file in this folder too, then write `![What it shows](picture.jpg)`.

## The 3D golfer

Put this in a post, with an empty line before and after it:

```
<div class="golf" data-swing="over-the-top" data-fault="Over the top" data-fix="The fix" data-fault-text="What goes wrong." data-fix-text="What to do instead."></div>
```

To open it from another side than behind, add `data-view="Face on"` or `data-view="Above"`.

`data-swing` is the name of a fault from `golf/tools/faults.mjs`. That file lists the faults in plain words, such as "right elbow away from the side, halfway down", and says how to add one. The fix is the same good swing every time, unless the fault has a fix of its own there, for a feel that is not quite that swing (see `club-to-the-sky`).
