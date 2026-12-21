---
type: requirement-spec
id: cli_uninstall_is-idempotent
verification:
  - name: "Acceptance platform checks in is-idempotent.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/uninstall/is-idempotent.test.ts
  - name: "Additional process checks in root-uninstall.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/root-uninstall.e2e.test.ts
---

# Uninstalling an extension the workspace does not desire is a safe no-op

## Statement

When uninstall targets an extension or MCP connection absent from desired state, it shall report a no-op and shall change no configuration, resolution, canonical content, or agent projection. Equivalent literal selectors shall name the same local subject in the no-op result.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/is-idempotent`.

- [`cli/mcps/inline-lifecycle-is-idempotent`](../mcps/inline-lifecycle-is-idempotent.requirement.spec.md)

## Evidence

Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.

Platform checks using decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
