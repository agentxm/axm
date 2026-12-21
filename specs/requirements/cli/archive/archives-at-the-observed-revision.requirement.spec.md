---
type: requirement-spec
id: cli_archive_archives-at-the-observed-revision
verification:
  - name: "Acceptance memory checks in archives-at-the-observed-revision.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/archival/archives-at-the-observed-revision.test.ts
  - name: "Additional process checks in workspace-registry-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts
---

# Archival uses the observed revision

## Statement

The archive command shall read the selected extension's archival revision, condition its write on that exact revision, normalize a supplied public message, preserve it on omission, clear it only on explicit clearing, reject setting and clearing together as a usage error before Registry access, and report the Registry's acknowledged transition.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/archive/archives-at-the-observed-revision`.

- [`apps/cli/src/root/lifecycle/command.ts`](../../../../apps/cli/src/root/lifecycle/command.ts)

- [`packages/core/workspace-features/src/publishing/lifecycle/archival.ts`](../../../../packages/core/workspace-features/src/publishing/lifecycle/archival.ts)

## Evidence

Memory checks using example, contract (per-change).

The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.
