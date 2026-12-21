---
type: requirement-spec
id: system_distribution_latest-selects-complete-release
verification:
  - name: "Memory checks in release-distribution.test.ts"
    source: ../../../../scripts/release-distribution.test.ts
---

# Latest selects a complete immutable release

## Statement

Production release publication shall expose a stable version as latest only after all required immutable artifacts and their source identity have been verified, preserve the prior selection on incomplete or conflicting publication, and prevent a retry or concurrent publisher from overwriting a newer selection.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

The object store enforces conditional writes and returns strongly consistent object reads; exact CI artifacts pass the canonical release asset validator before distribution.

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `system/distribution/latest-selects-complete-release`.

## Evidence

Memory checks using example (per-change).
