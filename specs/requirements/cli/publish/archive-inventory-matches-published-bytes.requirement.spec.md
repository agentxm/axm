---
type: requirement-spec
id: cli_publish_archive-inventory-matches-published-bytes
verification:
  - name: "Platform checks in archive-inventory-matches-published-bytes.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/archive/archive-inventory-matches-published-bytes.test.ts
---

# The publication archive matches its complete reported inventory

## Statement

Publish shall include every regular package-root file, executable mode, empty directory, and contained relative link (including cycles) as selected by the resolved Git-ignore or explicit include/exclude policy, with publication controls omitted and the distribution manifest sanitized, and report the complete included and excluded paths, byte sizes, matched inherited and all explicit patterns with origins and match counts, the count of unmatched inherited patterns omitted only from the explanation, warnings, total uncompressed archive and ZIP bytes, and SRI SHA-512 integrity that describe the archive it publishes without changing selection or policy identity.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/archive-inventory-matches-published-bytes`.

- [`apps/cli/help/topics/publish.md`](../../../../apps/cli/help/topics/publish.md)

- [`apps/cli/src/root/publish/command.test.ts`](../../../../apps/cli/src/root/publish/command.test.ts)

## Evidence

Platform checks using example, contract (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
