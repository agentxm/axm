---
__default__: patch
---

Messages, help topics, schema descriptions and documentation now say "extension" where they used "package" for the extension itself; "package" remains the name of the retained on-disk unit. Registry operations are named `get extension index` and `download extension archive`, and an index read made before a download reports the diagnostic operation `registry.index` in place of `registry.package-index`.
