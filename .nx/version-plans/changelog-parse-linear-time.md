---
__default__: minor
---

Reading a package's CHANGELOG.md takes time proportional to its size, so a crafted changelog with long runs of spaces or tabs in a heading, or with many version headings, no longer stalls `axm update` or `axm publish`.
