---
__default__: minor
---

Machine output names a release-age exception with one word. In `releaseAgeBypasses` entries, `exemptionScope` is now `exceptionScope`. In `axm list --outdated`, `assessment.exemption` is now `assessment.exception`, and its scope field is `exceptionScope`. The machine-output schema definition is titled "Release Age Exception". JSON and NDJSON consumers that read the old field names need to read the new ones.
