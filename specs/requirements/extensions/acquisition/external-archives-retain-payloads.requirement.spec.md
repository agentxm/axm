---
type: requirement-spec
id: extensions_acquisition_external-archives-retain-payloads
verification:
  - name: "Platform checks in external-archives-retain-payloads.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/acquisition/external-archives-retain-payloads.test.ts
---

# External archives retain package bytes, modes, and contained links

## Statement

AXM shall acquire ZIP, tar, and gzip-compressed tar payloads without rewriting content or executable modes, retain contained relative symbolic links, hold an operation extraction slot while extracting, refuse unsafe archive paths, ambiguous members, non-directory ancestors, escaping links, unsupported special entries, undecodable content, content that differs from its declared sizes, and content exceeding bounded acquisition limits, and leave the staging directory unwritten when refusing content or cancelled during decoding.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Extension adoption](../../../axm.system.spec.md#extension-adoption)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extensions/acquisition/external-archives-retain-payloads`.

## Evidence

Platform checks using example, decision-table (per-change).

Real staging directories expose archive modes and link behavior.
