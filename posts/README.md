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
