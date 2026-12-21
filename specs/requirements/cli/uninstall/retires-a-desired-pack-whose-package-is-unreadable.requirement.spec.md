---
type: requirement-spec
id: cli_uninstall_retires-a-desired-pack-whose-package-is-unreadable
verification:
  - name: "Acceptance platform checks in retires-a-desired-pack-whose-package-is-unreadable.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/uninstall/retires-a-desired-pack-whose-package-is-unreadable.test.ts
  - name: "Additional process checks in root-uninstall.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/root-uninstall.e2e.test.ts
---

# Uninstall retires a desired pack whose package cannot be read

## Statement

When uninstall targets a desired pack whose package manifest is missing or cannot be decoded, and every other desired pack is intact, AXM shall remove the pack's configuration and accepted resolution, shall delete no content it could not verify, shall report the removal as registration-only naming the unreadable manifest, and shall reach the same decision in preview and apply; accepted external Pack declarations shall continue to establish shared and direct member retention even when acquired manifests are unreadable, while an unresolved authored Pack graph shall remain blocked and shall change nothing.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/retires-a-desired-pack-whose-package-is-unreadable`.

## Evidence

Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
