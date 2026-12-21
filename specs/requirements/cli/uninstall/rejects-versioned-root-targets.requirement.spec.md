---
type: requirement-spec
id: cli_uninstall_rejects-versioned-root-targets
verification:
  - name: "Acceptance memory checks in rejects-versioned-root-targets.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/uninstall/rejects-versioned-root-targets.test.ts
  - name: "Additional process checks in root-uninstall.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/root-uninstall.e2e.test.ts
---

# Root uninstall requires an unversioned extension identity

## Statement

Root uninstall shall accept an unversioned extension FQN. A supplied version or version constraint shall produce a usage error before workspace removal, explain the unversioned FQN grammar, and suggest the same extension without its version suffix.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/rejects-versioned-root-targets`.

## Evidence

Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.

Memory checks using decision-table (per-change).
