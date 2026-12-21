---
__default__: minor
---

Flags, rule ids, and fields that name an extension now say so. `axm fork --package` is now `--source-extension`, and `axm publish --package-version` is now `--extension-version`. The lint rule `workspace/authored-package-declared` is now `workspace/authored-extension-declared`; update any `axm.json` lint configuration that names it. The hook fixture receipt and machine-output field `package` is now `extension`; run `axm hooks test` again to refresh existing receipts. `axm help publish` now says each Registry holding a renamed extension is handled on its own.
